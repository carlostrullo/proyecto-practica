from __future__ import annotations

from datetime import datetime, timezone
from hashlib import sha256
from io import BytesIO, StringIO
from threading import Lock
from typing import Any
from uuid import uuid4
from xml.sax.saxutils import escape as xml_escape
import json
import unicodedata
import zipfile

import httpx
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import get_settings
from app.core.database import SessionLocal
from app.db import base as _model_registry
from app.models.client import Client
from app.models.lead import AgentDecision, LeadContact, LeadConversation, LeadMessage, LeadScore
from app.schemas.lead import (
    LeadContactDetailRead,
    LeadContactRead,
    LeadConversationRead,
    LeadBulkSyncJobRead,
    LeadFeedbackRead,
    LeadFeedbackRequest,
    LeadIngestResponse,
    LeadMessageRead,
    LeadReviewSummary,
    LeadScoreBatchResponse,
    LeadScoreRead,
    LeadSourceRead,
    LeadSyncSampleResponse,
)


class LeadServiceError(Exception):
    pass


_CLASSIFICATION_FEEDBACK_VALUES = {"correct", "incorrect"}
_APPOINTMENT_FEEDBACK_VALUES = {"yes", "no"}
_CORRECTED_CATEGORY_VALUES = {"agendado", "caliente", "tibio", "frio", "no_calificado"}
_EXPORT_CONVERSATION_PAGE_SIZE = 100
_EXPORT_MESSAGE_PAGE_SIZE = 100
_EXPORT_MAX_CONVERSATIONS = 20_000
_EXPORT_MAX_MESSAGES_PER_CONVERSATION = 5_000
_BULK_SYNC_CONVERSATION_PAGE_SIZE = 100
_BULK_SYNC_MAX_CONVERSATIONS = 20_000
_BULK_SYNC_JOBS: dict[str, dict[str, Any]] = {}
_BULK_SYNC_JOBS_LOCK = Lock()


_INTENT_KEYWORDS = (
    "precio",
    "valor",
    "costo",
    "cotizacion",
    "cotizar",
    "presupuesto",
    "informacion",
    "info",
    "me interesa",
    "quiero",
    "necesito",
    "agenda",
    "agendar",
    "cita",
    "llamada",
    "disponible",
    "cuando",
    "donde",
    "ubicacion",
)
_URGENCY_KEYWORDS = (
    "hoy",
    "manana",
    "urgente",
    "rapido",
    "ya",
    "lo antes",
    "cuanto antes",
    "esta semana",
)
_BUDGET_KEYWORDS = (
    "presupuesto",
    "pagar",
    "cuanto vale",
    "cuanto cuesta",
    "precio",
    "valor",
    "financiacion",
)
_NEGATIVE_KEYWORDS = (
    "no me interesa",
    "no gracias",
    "despues",
    "luego",
    "solo mirando",
    "muy caro",
    "no tengo dinero",
    "no puedo",
)
_AUTHORITY_KEYWORDS = (
    "soy el dueno",
    "soy la duena",
    "mi empresa",
    "mi negocio",
    "para mi",
    "para nosotros",
    "decido",
)
_OBJECTION_KEYWORDS = {
    "precio": ("caro", "costoso", "precio", "valor", "presupuesto", "dinero"),
    "tiempo": ("despues", "luego", "mas tarde", "no puedo", "sin tiempo"),
    "confianza": ("seguro", "garantia", "opiniones", "referencias", "confiable"),
    "ubicacion": ("donde", "ubicacion", "direccion", "ciudad", "sede"),
}
_APPOINTMENT_CONFIRMATION_KEYWORDS = (
    "recordatorio para tu cita",
    "confirmacion de tu cita",
    "te confirmo que tu cita",
    "cita confirmada",
    "cita programada",
    "cita agendada",
    "cita esta agendada",
    "cita esta agendado",
    "esta agendada",
    "esta agendado",
    "esta programada",
    "esta programado",
    "cita ha sido agendada",
    "tu cita ha sido agendada",
    "ha sido agendada",
    "fue agendada",
    "tu agenda sera cancelada",
    "agenda sera cancelada",
    "agenda sera reprogramada",
    "solo podemos esperarte",
    "tienes una cita",
    "te espero",
)
_APPOINTMENT_REMINDER_KEYWORDS = (
    "recordatorio",
    "te esperamos",
    "solo podemos esperarte",
    "asistencia",
)
_APPOINTMENT_CONTEXT_KEYWORDS = (
    "cita",
    "agenda",
    "agendada",
    "agendado",
    "tratamiento",
    "reprogramada",
    "cancelada",
)
_APPOINTMENT_OUTREACH_KEYWORDS = (
    "aun puedes agendar",
    "puedes agendar",
    "agenda tu cita",
    "agendar tu cita",
    "revisar disponibilidad",
    "te queda alguna duda",
    "alguna duda",
    "te ayudo",
    "saludamos nuevamente",
    "iniciar tu tratamiento",
)
_CONTACT_CONFIRMATION_KEYWORDS = (
    "confirmo",
    "confirmado",
    "confirmada",
    "si confirmo",
    "si, confirmo",
    "si claro",
    "claro que si",
    "listo",
    "ok",
    "okay",
    "de acuerdo",
    "perfecto",
)


def _first_value(payload: dict[str, Any], *keys: str) -> Any:
    for key in keys:
        value = payload.get(key)
        if value not in (None, ""):
            return value
    return None


def _normalize_string(value: Any) -> str | None:
    if value is None:
        return None
    normalized = str(value).strip()
    return normalized or None


def _normalize_tags(value: Any) -> list[str]:
    if value is None:
        return []
    if isinstance(value, list):
        return [str(item).strip() for item in value if str(item).strip()]
    if isinstance(value, str):
        return [item.strip() for item in value.split(",") if item.strip()]
    return []


def _parse_datetime(value: Any) -> datetime | None:
    if value in (None, ""):
        return None
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if isinstance(value, (int, float)):
        timestamp = float(value)
        if timestamp > 10_000_000_000:
            timestamp = timestamp / 1000
        return datetime.fromtimestamp(timestamp, tz=timezone.utc)
    if isinstance(value, str):
        candidate = value.strip()
        if not candidate:
            return None
        if candidate.isdigit():
            return _parse_datetime(int(candidate))
        try:
            return datetime.fromisoformat(candidate.replace("Z", "+00:00"))
        except ValueError:
            return None
    return None


def _message_fingerprint(payload: dict[str, Any], location_id: str | None) -> str:
    parts = [
        location_id or "",
        _normalize_string(_first_value(payload, "conversationId", "conversation_id", "conversationID")) or "",
        _normalize_string(_first_value(payload, "contactId", "contact_id", "contactID")) or "",
        _normalize_string(_first_value(payload, "body", "message", "lastMessageBody", "text")) or "",
        _normalize_string(_first_value(payload, "dateAdded", "createdAt", "timestamp", "lastMessageDate")) or "",
    ]
    return f"fingerprint:{sha256('|'.join(parts).encode('utf-8')).hexdigest()}"


def _unwrap_event(payload: dict[str, Any]) -> dict[str, Any]:
    nested = payload.get("event") or payload.get("payload")
    if isinstance(nested, dict):
        return nested
    return payload


def _resolve_client(db: Session, payload: dict[str, Any], client_id: int | None) -> Client:
    requested_client_id = client_id or payload.get("client_id")
    if requested_client_id:
        client = db.get(Client, int(requested_client_id))
        if client is None:
            raise LeadServiceError("Client not found for lead ingestion.")
        return client

    clients = list(db.scalars(select(Client).order_by(Client.id.asc()).limit(2)).all())
    if len(clients) == 1:
        return clients[0]
    raise LeadServiceError("Lead ingestion requires client_id when more than one client exists.")


def _resolve_default_lead_client(db: Session) -> Client | None:
    settings = get_settings()
    configured_client_id = _normalize_string(settings.GHL_CLIENT_ID)
    if configured_client_id and configured_client_id.isdigit():
        client = db.get(Client, int(configured_client_id))
        if client:
            return client
    return db.scalars(select(Client).order_by(Client.id.asc()).limit(1)).first()


def _configured_ghl_location_ids(settings: Any | None = None) -> list[str]:
    return [item["location_id"] for item in _configured_ghl_integrations(settings)]


def _configured_ghl_integrations(settings: Any | None = None) -> list[dict[str, str | None]]:
    settings = settings or get_settings()
    integrations: list[dict[str, str | None]] = []

    def upsert(location_id: str | None, token: str | None, source: str) -> None:
        normalized_location_id = _normalize_string(location_id)
        if not normalized_location_id:
            return
        normalized_token = _normalize_string(token)
        for item in integrations:
            if item["location_id"] == normalized_location_id:
                if normalized_token:
                    item["token"] = normalized_token
                    item["source"] = source
                return
        integrations.append(
            {
                "location_id": normalized_location_id,
                "token": normalized_token,
                "source": source,
            }
        )

    explicit_integrations = settings.GHL_LOCATION_INTEGRATIONS or []
    if explicit_integrations:
        for item in explicit_integrations:
            if not isinstance(item, dict):
                continue
            location_id = item.get("location_id") or item.get("locationId") or item.get("location")
            token = (
                item.get("token")
                or item.get("integration_token")
                or item.get("private_integration_token")
                or item.get("privateIntegrationToken")
            )
            upsert(location_id, token, "integration_list")
        return integrations

    legacy_token = _normalize_string(settings.GHL_PRIVATE_INTEGRATION_TOKEN)
    upsert(settings.GHL_LOCATION_ID, legacy_token, "legacy_primary")

    for location_id in settings.GHL_LOCATION_IDS or []:
        upsert(location_id, legacy_token, "legacy_list")

    return integrations


def _default_ghl_location_id(settings: Any | None = None) -> str | None:
    location_ids = _configured_ghl_location_ids(settings)
    return location_ids[0] if location_ids else None


def _ghl_token_for_location(location_id: str | None, settings: Any | None = None) -> str | None:
    normalized_location_id = _normalize_string(location_id)
    for item in _configured_ghl_integrations(settings):
        if item["location_id"] == normalized_location_id:
            return _normalize_string(item.get("token"))
    return _normalize_string((settings or get_settings()).GHL_PRIVATE_INTEGRATION_TOKEN)


def _ghl_headers(token: str | None = None) -> dict[str, str]:
    settings = get_settings()
    return {
        "Authorization": f"Bearer {token or settings.GHL_PRIVATE_INTEGRATION_TOKEN}",
        "Version": settings.GHL_API_VERSION,
        "Accept": "application/json",
        "User-Agent": "AltineaLeadPrequal/0.1 (+https://localhost)",
    }


def _fetch_ghl_location_summary(location_id: str | None, token: str | None = None) -> dict[str, Any]:
    settings = get_settings()
    request_token = token or _ghl_token_for_location(location_id, settings)
    if not request_token or not location_id:
        return {}

    url = f"{settings.GHL_API_BASE_URL.rstrip('/')}/locations/{location_id}"
    try:
        with httpx.Client(timeout=20) as client:
            response = client.get(url, headers=_ghl_headers(request_token))
            response.raise_for_status()
            payload = response.json()
    except httpx.HTTPError:
        return {}

    location = payload.get("location") if isinstance(payload, dict) else None
    return location if isinstance(location, dict) else {}


def _extract_ghl_messages(payload: Any) -> list[dict[str, Any]]:
    if not isinstance(payload, dict):
        return []
    candidates = [payload.get("messages"), payload.get("conversationMessages"), payload.get("data")]
    for candidate in candidates:
        if isinstance(candidate, list):
            return [item for item in candidate if isinstance(item, dict)]
        if isinstance(candidate, dict):
            nested_candidates = [candidate.get("messages"), candidate.get("items"), candidate.get("data")]
            for nested in nested_candidates:
                if isinstance(nested, list):
                    return [item for item in nested if isinstance(item, dict)]
    return []


def _fetch_ghl_conversation_messages(conversation_id: str | None, token: str | None = None) -> list[dict[str, Any]]:
    settings = get_settings()
    request_token = token or _normalize_string(settings.GHL_PRIVATE_INTEGRATION_TOKEN)
    if not request_token or not conversation_id:
        return []

    url = f"{settings.GHL_API_BASE_URL.rstrip('/')}/conversations/{conversation_id}/messages"
    try:
        with httpx.Client(timeout=30) as client:
            response = client.get(url, headers=_ghl_headers(request_token))
            response.raise_for_status()
            payload = response.json()
    except httpx.HTTPError:
        return []
    return _extract_ghl_messages(payload)


def _location_display_name(location_id: str | None, location_summary: dict[str, Any] | None = None) -> str:
    summary = location_summary or {}
    for key in ("name", "business", "domain", "website"):
        value = summary.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    if location_id:
        return f"Subcuenta Grow Level {location_id[-6:]}"
    return "Subcuenta Grow Level"


def _build_contact_url(contact_id: str | None) -> str | None:
    settings = get_settings()
    template = getattr(settings, "GHL_CONTACT_URL_TEMPLATE", None)
    if template and contact_id:
        return template.replace("{contactId}", contact_id)
    return None


def _build_conversation_url(conversation_id: str | None, contact_id: str | None) -> str | None:
    settings = get_settings()
    template = getattr(settings, "GHL_CONVERSATION_URL_TEMPLATE", None)
    if template and conversation_id:
        return template.replace("{conversationId}", conversation_id).replace("{contactId}", contact_id or "")
    return None


def _latest_score(contact: LeadContact) -> LeadScore | None:
    scores = sorted(contact.scores, key=lambda item: item.created_at, reverse=True)
    return scores[0] if scores else None


def _latest_feedback_decision(contact: LeadContact) -> AgentDecision | None:
    feedbacks = sorted(
        [decision for decision in contact.decisions if decision.decision_type == "human_feedback"],
        key=lambda item: item.created_at,
        reverse=True,
    )
    return feedbacks[0] if feedbacks else None


def _feedback_output(decision: AgentDecision | None) -> dict[str, Any]:
    if not decision:
        return {}
    return decision.output_payload or {}


def _feedback_corrected_category(decision: AgentDecision | None) -> str | None:
    return _normalize_string(_feedback_output(decision).get("corrected_category"))


def _is_feedback_reviewed(decision: AgentDecision | None) -> bool:
    if not decision:
        return False
    output = _feedback_output(decision)
    return bool(
        _normalize_string(output.get("classification_feedback"))
        or _normalize_string(output.get("appointment_feedback"))
        or _normalize_string(output.get("corrected_category"))
        or _normalize_string(decision.reason)
    )


def _auto_category(contact: LeadContact) -> str | None:
    score = _latest_score(contact)
    return score.category if score else None


def _review_is_corrected(contact: LeadContact) -> bool:
    feedback = _latest_feedback_decision(contact)
    corrected_category = _feedback_corrected_category(feedback)
    auto_category = _auto_category(contact)
    if corrected_category and auto_category:
        return corrected_category != auto_category
    output = _feedback_output(feedback)
    return _normalize_string(output.get("classification_feedback")) == "incorrect"


def _review_is_agreed(contact: LeadContact) -> bool:
    feedback = _latest_feedback_decision(contact)
    corrected_category = _feedback_corrected_category(feedback)
    auto_category = _auto_category(contact)
    if corrected_category and auto_category:
        return corrected_category == auto_category
    output = _feedback_output(feedback)
    return _normalize_string(output.get("classification_feedback")) == "correct"


def _matches_review_filter(contact: LeadContact, review_filter: str | None) -> bool:
    if not review_filter or review_filter == "all":
        return True

    feedback = _latest_feedback_decision(contact)
    reviewed = _is_feedback_reviewed(feedback)
    auto_category = _auto_category(contact)
    corrected_category = _feedback_corrected_category(feedback)

    if review_filter == "pending_review":
        return not reviewed
    if review_filter == "reviewed":
        return reviewed
    if review_filter == "agreed":
        return reviewed and _review_is_agreed(contact)
    if review_filter == "corrected":
        return reviewed and _review_is_corrected(contact)
    if review_filter == "appointment_false_positive":
        return reviewed and auto_category == "agendado" and corrected_category and corrected_category != "agendado"
    if review_filter == "appointment_missed":
        return reviewed and auto_category != "agendado" and corrected_category == "agendado"
    if review_filter == "no_score":
        return auto_category is None

    raise LeadServiceError("Invalid review filter value.")


def _matches_category_filter(contact: LeadContact, category_filter: str | None) -> bool:
    if not category_filter or category_filter == "all":
        return True
    if category_filter == "sin_score":
        return _auto_category(contact) is None
    if category_filter not in _CORRECTED_CATEGORY_VALUES:
        raise LeadServiceError("Invalid category filter value.")
    return _auto_category(contact) == category_filter


def _build_contact_read(contact: LeadContact) -> LeadContactRead:
    conversations = sorted(
        contact.conversations,
        key=lambda item: item.last_message_at or item.updated_at or item.created_at,
        reverse=True,
    )
    messages = sorted(
        contact.messages,
        key=lambda item: item.sent_at or item.created_at,
        reverse=True,
    )
    scores = sorted(contact.scores, key=lambda item: item.created_at, reverse=True)
    latest_feedback = _latest_feedback_decision(contact)

    return LeadContactRead(
        id=contact.id,
        client_id=contact.client_id,
        provider=contact.provider,
        location_id=contact.location_id,
        external_contact_id=contact.external_contact_id,
        full_name=contact.full_name,
        first_name=contact.first_name,
        last_name=contact.last_name,
        email=contact.email,
        phone=contact.phone,
        source=contact.source,
        status=contact.status,
        tags=contact.tags or [],
        assigned_to=contact.assigned_to,
        contact_url=contact.contact_url,
        last_message_at=contact.last_message_at,
        created_at=contact.created_at,
        updated_at=contact.updated_at,
        latest_conversation=LeadConversationRead.model_validate(conversations[0]) if conversations else None,
        latest_score=LeadScoreRead.model_validate(scores[0]) if scores else None,
        latest_message=LeadMessageRead.model_validate(messages[0]) if messages else None,
        latest_feedback=_decision_to_feedback_read(latest_feedback) if latest_feedback else None,
    )


def _decision_to_feedback_read(decision: AgentDecision) -> LeadFeedbackRead:
    output = decision.output_payload or {}
    return LeadFeedbackRead(
        id=decision.id,
        classification_feedback=_normalize_string(output.get("classification_feedback")),
        appointment_feedback=_normalize_string(output.get("appointment_feedback")),
        corrected_category=_normalize_string(output.get("corrected_category")),
        note=decision.reason,
        created_at=decision.created_at,
    )


def _build_contact_detail_read(contact: LeadContact) -> LeadContactDetailRead:
    base = _build_contact_read(contact)
    base_data = base.model_dump()
    base_data.pop("latest_feedback", None)
    conversations = sorted(
        contact.conversations,
        key=lambda item: item.last_message_at or item.updated_at or item.created_at,
        reverse=True,
    )
    messages = _sorted_messages(contact)
    scores = sorted(contact.scores, key=lambda item: item.created_at, reverse=True)
    feedbacks = sorted(
        [decision for decision in contact.decisions if decision.decision_type == "human_feedback"],
        key=lambda item: item.created_at,
        reverse=True,
    )

    return LeadContactDetailRead(
        **base_data,
        conversations=[LeadConversationRead.model_validate(item) for item in conversations],
        messages=[LeadMessageRead.model_validate(item) for item in messages],
        scores=[LeadScoreRead.model_validate(item) for item in scores],
        latest_feedback=_decision_to_feedback_read(feedbacks[0]) if feedbacks else None,
        feedbacks=[_decision_to_feedback_read(item) for item in feedbacks],
    )


def _load_contact_with_children(db: Session, contact_id: int) -> LeadContact:
    statement = (
        select(LeadContact)
        .options(
            selectinload(LeadContact.conversations),
            selectinload(LeadContact.messages),
            selectinload(LeadContact.scores),
            selectinload(LeadContact.decisions),
        )
        .where(LeadContact.id == contact_id)
        .execution_options(populate_existing=True)
    )
    contact = db.scalars(statement).first()
    if contact is None:
        raise LeadServiceError("Lead contact not found.")
    return contact


def _normalize_for_scoring(value: str | None) -> str:
    if not value:
        return ""
    normalized = unicodedata.normalize("NFKD", value.lower())
    without_accents = "".join(char for char in normalized if not unicodedata.combining(char))
    return " ".join(without_accents.split())


def _contains_any(text: str, keywords: tuple[str, ...]) -> bool:
    return any(keyword in text for keyword in keywords)


def _has_appointment_signal(text: str) -> bool:
    has_confirmation = _contains_any(text, _APPOINTMENT_CONFIRMATION_KEYWORDS)
    if not has_confirmation and _contains_any(text, _APPOINTMENT_OUTREACH_KEYWORDS):
        return False
    if has_confirmation:
        return True
    return _contains_any(text, _APPOINTMENT_REMINDER_KEYWORDS) and _contains_any(
        text,
        _APPOINTMENT_CONTEXT_KEYWORDS,
    )


def _message_body(message: LeadMessage) -> str | None:
    return _normalize_string(message.body)


def _message_sort_key(message: LeadMessage) -> datetime:
    return message.sent_at or message.created_at or datetime.min.replace(tzinfo=timezone.utc)


def _sorted_messages(contact: LeadContact) -> list[LeadMessage]:
    return sorted(
        contact.messages,
        key=_message_sort_key,
    )


def _all_message_text(contact: LeadContact) -> str:
    bodies = [_message_body(message) for message in _sorted_messages(contact)]
    return "\n".join(body for body in bodies if body)


def _has_contact_confirmation_reply(contact: LeadContact, scoring_text: str) -> bool:
    if not _contains_any(scoring_text, _APPOINTMENT_CONTEXT_KEYWORDS):
        return False
    for message in _sorted_messages(contact):
        direction = _normalize_for_scoring(message.direction)
        if direction and direction != "inbound":
            continue
        body = _normalize_for_scoring(_message_body(message))
        if not body:
            continue
        short_reply = len(body) <= 80
        if short_reply and any(body == keyword or body.startswith(f"{keyword} ") for keyword in _CONTACT_CONFIRMATION_KEYWORDS):
            return True
        if _contains_any(body, ("confirmo", "confirmado", "confirmada")):
            return True
    return False


def _latest_conversation(contact: LeadContact) -> LeadConversation | None:
    conversations = sorted(
        contact.conversations,
        key=lambda item: item.last_message_at or item.updated_at or item.created_at,
        reverse=True,
    )
    return conversations[0] if conversations else None


def _latest_message(contact: LeadContact) -> LeadMessage | None:
    messages = sorted(
        contact.messages,
        key=_message_sort_key,
        reverse=True,
    )
    return messages[0] if messages else None


def _score_category(score: int, hot_threshold: int) -> str:
    if score >= hot_threshold:
        return "caliente"
    if score >= 50:
        return "tibio"
    if score >= 25:
        return "frio"
    return "no_calificado"


def _score_summary(category: str, reasons: list[str], objections: list[str], has_message: bool) -> str:
    if not has_message:
        return "Lead sin mensaje suficiente para precalificar."
    if category == "agendado":
        return "Lead con cita detectada; esta conversacion es material valioso para analizar patrones de conversion."
    if category == "caliente":
        return "Lead prioritario: muestra senales claras para contacto comercial inmediato."
    if category == "tibio":
        return "Lead con interes identificable; conviene responder y profundizar necesidad."
    if category == "frio":
        return "Lead con senales iniciales, pero aun requiere contexto antes de priorizar."
    if objections:
        return "Lead con baja prioridad por objeciones o senales de poco interes."
    if reasons:
        return "Lead con informacion parcial; queda pendiente validar intencion."
    return "Lead sin senales comerciales suficientes en el ultimo mensaje."


def _next_best_action(category: str, objections: list[str]) -> str:
    if category == "agendado":
        return "Marcar como conversion y revisar mensajes previos para extraer patrones de entrenamiento."
    if category == "caliente":
        return "Responder hoy desde Grow Level y proponer siguiente paso concreto."
    if category == "tibio":
        return "Responder desde Grow Level con una pregunta de calificacion y oferta clara."
    if category == "frio":
        return "Mantener en seguimiento y pedir contexto antes de escalar."
    if objections:
        return "Resolver la objecion principal antes de intentar agendar."
    return "No alertar todavia; esperar una nueva senal del lead."


def _calculate_rules_score(contact: LeadContact) -> dict[str, Any]:
    settings = get_settings()
    latest_message = _latest_message(contact)
    latest_conversation = _latest_conversation(contact)
    latest_body = (
        latest_message.body
        if latest_message and latest_message.body
        else latest_conversation.last_message_body if latest_conversation else None
    )
    conversation_body = _all_message_text(contact) or latest_body
    tags_text = " ".join(contact.tags or [])
    scoring_text = _normalize_for_scoring(
        " ".join(
            item
            for item in [
                conversation_body,
                contact.source,
                tags_text,
                latest_conversation.channel if latest_conversation else None,
            ]
            if item
        )
    )

    score = 0
    reasons: list[str] = []
    matched: list[str] = []

    if latest_body:
        score += 10
        reasons.append("Tiene mensaje reciente para analizar.")
    if contact.phone or contact.email:
        score += 10
        reasons.append("Tiene datos de contacto disponibles.")
    if contact.full_name or contact.first_name or contact.last_name:
        score += 5
        reasons.append("El contacto tiene nombre identificable.")
    if _contains_any(scoring_text, _INTENT_KEYWORDS):
        score += 30
        reasons.append("Muestra intencion comercial o pide informacion.")
        matched.append("intencion")
    if _contains_any(scoring_text, _URGENCY_KEYWORDS):
        score += 18
        reasons.append("Menciona urgencia o un momento cercano.")
        matched.append("urgencia")
    if _contains_any(scoring_text, _BUDGET_KEYWORDS):
        score += 12
        reasons.append("Trae senales de presupuesto o precio.")
        matched.append("presupuesto")
    if _contains_any(scoring_text, _AUTHORITY_KEYWORDS):
        score += 8
        reasons.append("Sugiere autoridad o decision propia.")
        matched.append("autoridad")
    if latest_body and "?" in latest_body:
        score += 5
        reasons.append("Hace una pregunta directa.")

    appointment_detected = _has_appointment_signal(scoring_text) or _has_contact_confirmation_reply(
        contact,
        scoring_text,
    )
    if appointment_detected:
        score = max(score, 92)
        reasons.append("Se detecto recordatorio o confirmacion de cita; el lead ya agendo.")
        matched.append("agendamiento")

    objections = [
        label
        for label, keywords in _OBJECTION_KEYWORDS.items()
        if _contains_any(scoring_text, keywords)
    ]
    if objections:
        reasons.append(f"Se detectaron objeciones potenciales: {', '.join(objections)}.")

    if _contains_any(scoring_text, _NEGATIVE_KEYWORDS):
        score -= 25
        reasons.append("Incluye una senal negativa o de baja prioridad.")
        matched.append("senal_negativa")

    score = max(0, min(100, score))
    hot_threshold = max(1, min(100, settings.LEAD_ALERT_SCORE_THRESHOLD))
    category = "agendado" if appointment_detected else _score_category(score, hot_threshold)
    signal_count = len(reasons)
    confidence = 0.2
    if latest_body:
        confidence += 0.2
        confidence += min(len(latest_body), 240) / 240 * 0.18
    if contact.phone or contact.email:
        confidence += 0.12
    confidence += min(signal_count, 5) * 0.07
    if appointment_detected:
        confidence += 0.1
    confidence = round(max(0.05, min(0.95, confidence)), 2)

    return {
        "score": score,
        "category": category,
        "confidence": confidence,
        "summary": _score_summary(category, reasons, objections, bool(latest_body)),
        "reasons": reasons,
        "objections": objections,
        "next_best_action": _next_best_action(category, objections),
        "latest_conversation_id": latest_conversation.id if latest_conversation else None,
        "matched_signals": matched,
        "appointment_detected": appointment_detected,
        "text_length": len(scoring_text),
    }


def _find_contact(
    db: Session,
    provider: str,
    location_id: str | None,
    external_contact_id: str | None,
    phone: str | None,
    email: str | None,
) -> LeadContact | None:
    if external_contact_id:
        contact = db.scalars(
            select(LeadContact).where(
                LeadContact.provider == provider,
                LeadContact.location_id == location_id,
                LeadContact.external_contact_id == external_contact_id,
            )
        ).first()
        if contact:
            return contact
    if phone:
        return db.scalars(
            select(LeadContact).where(
                LeadContact.provider == provider,
                LeadContact.location_id == location_id,
                LeadContact.phone == phone,
            )
        ).first()
    if email:
        return db.scalars(
            select(LeadContact).where(
                LeadContact.provider == provider,
                LeadContact.location_id == location_id,
                LeadContact.email == email,
            )
        ).first()
    return None


def ingest_ghl_event(db: Session, payload: dict[str, Any], client_id: int | None = None) -> LeadIngestResponse:
    event = _unwrap_event(payload)
    client = _resolve_client(db, payload, client_id)
    settings = get_settings()
    provider = "ghl"
    location_id = _normalize_string(
        _first_value(event, "locationId", "location_id", "locationID")
        or payload.get("locationId")
        or _default_ghl_location_id(settings)
    )
    external_contact_id = _normalize_string(
        _first_value(event, "contactId", "contact_id", "contactID", "contact", "id")
    )
    external_conversation_id = _normalize_string(
        _first_value(event, "conversationId", "conversation_id", "conversationID")
    )
    phone = _normalize_string(_first_value(event, "phone", "contactPhone", "contact_phone"))
    email = _normalize_string(_first_value(event, "email", "contactEmail", "contact_email"))
    first_name = _normalize_string(_first_value(event, "firstName", "first_name", "contactFirstName"))
    last_name = _normalize_string(_first_value(event, "lastName", "last_name", "contactLastName"))
    full_name = _normalize_string(_first_value(event, "fullName", "full_name", "contactName", "name"))
    if not full_name:
        full_name = " ".join(part for part in [first_name, last_name] if part) or None

    last_message_body = _normalize_string(_first_value(event, "body", "message", "lastMessageBody", "text"))
    event_time = _parse_datetime(_first_value(event, "dateAdded", "createdAt", "timestamp", "lastMessageDate"))
    message_id = _normalize_string(_first_value(event, "messageId", "message_id", "messageID", "id"))
    if not message_id and last_message_body:
        message_id = _message_fingerprint(event, location_id)
    conversation_external_id = external_conversation_id or (
        f"contact:{external_contact_id or phone or email or message_id or 'unknown'}"
    )

    contact = _find_contact(db, provider, location_id, external_contact_id, phone, email)
    created_contact = contact is None
    if contact is None:
        contact = LeadContact(
            client_id=client.id,
            provider=provider,
            location_id=location_id,
            external_contact_id=external_contact_id,
        )
        db.add(contact)

    contact.full_name = full_name or contact.full_name
    contact.first_name = first_name or contact.first_name
    contact.last_name = last_name or contact.last_name
    contact.email = email or contact.email
    contact.phone = phone or contact.phone
    contact.source = _normalize_string(_first_value(event, "source", "contactSource")) or contact.source
    contact.tags = _normalize_tags(_first_value(event, "tags", "contactTags")) or contact.tags
    contact.assigned_to = _normalize_string(_first_value(event, "assignedTo", "assigned_to", "owner")) or contact.assigned_to
    contact.contact_url = _build_contact_url(external_contact_id) or contact.contact_url
    contact.raw_payload = event
    if event_time and (contact.last_message_at is None or event_time > contact.last_message_at):
        contact.last_message_at = event_time

    conversation = None
    created_conversation = False
    if external_conversation_id or last_message_body:
        conversation = db.scalars(
            select(LeadConversation).where(
                LeadConversation.provider == provider,
                LeadConversation.location_id == location_id,
                LeadConversation.external_conversation_id == conversation_external_id,
            )
        ).first()
        if conversation is None:
            created_conversation = True
            conversation = LeadConversation(
                client_id=client.id,
                lead_contact_id=contact.id if contact.id else None,
                provider=provider,
                location_id=location_id,
                external_conversation_id=conversation_external_id,
            )
            db.add(conversation)
            db.flush()
        conversation.lead_contact_id = contact.id
        conversation.channel = _normalize_string(_first_value(event, "type", "messageType", "lastMessageType")) or conversation.channel
        conversation.status = _normalize_string(_first_value(event, "status", "conversationStatus")) or conversation.status
        conversation.unread_count = int(_first_value(event, "unreadCount", "unread_count") or conversation.unread_count or 0)
        conversation.last_message_body = last_message_body or conversation.last_message_body
        conversation.conversation_url = (
            _build_conversation_url(external_conversation_id, external_contact_id) or conversation.conversation_url
        )
        conversation.raw_payload = event
        if event_time and (conversation.last_message_at is None or event_time > conversation.last_message_at):
            conversation.last_message_at = event_time

    message = None
    created_message = False
    if message_id and last_message_body:
        message = db.scalars(
            select(LeadMessage).where(
                LeadMessage.provider == provider,
                LeadMessage.location_id == location_id,
                LeadMessage.external_message_id == message_id,
            )
        ).first()
        if message is None:
            created_message = True
            message = LeadMessage(
                client_id=client.id,
                lead_contact_id=contact.id,
                lead_conversation_id=conversation.id if conversation else None,
                provider=provider,
                location_id=location_id,
                external_message_id=message_id,
            )
            db.add(message)
        message.lead_contact_id = contact.id
        message.lead_conversation_id = conversation.id if conversation else message.lead_conversation_id
        message.direction = _normalize_string(_first_value(event, "direction", "messageDirection")) or "inbound"
        message.message_type = _normalize_string(_first_value(event, "type", "messageType", "lastMessageType"))
        message.sender_type = _normalize_string(_first_value(event, "senderType", "sender_type"))
        message.body = last_message_body
        message.raw_payload = event
        message.sent_at = event_time

    db.flush()
    decision = AgentDecision(
        client_id=client.id,
        lead_contact_id=contact.id,
        lead_conversation_id=conversation.id if conversation else None,
        decision_type="ingestion",
        action="stored_ghl_event",
        confidence=1,
        reason="Evento de Grow Level almacenado en modo dry_run. No se enviaron mensajes ni alertas.",
        input_payload={"provider": provider, "location_id": location_id},
        output_payload={
            "created_contact": created_contact,
            "created_conversation": created_conversation,
            "created_message": created_message,
        },
        sources=[],
    )
    db.add(decision)
    db.commit()

    hydrated = _load_contact_with_children(db, contact.id)
    return LeadIngestResponse(
        dry_run=settings.LEAD_AGENT_DRY_RUN,
        created_contact=created_contact,
        created_conversation=created_conversation,
        created_message=created_message,
        contact=_build_contact_read(hydrated),
        conversation=LeadConversationRead.model_validate(conversation) if conversation else None,
        message=LeadMessageRead.model_validate(message) if message else None,
        warnings=[] if last_message_body else ["Evento almacenado sin cuerpo de mensaje."],
    )


def list_leads(
    db: Session,
    client_id: int | None = None,
    location_id: str | None = None,
    limit: int = 50,
    offset: int = 0,
    review_filter: str | None = None,
    category_filter: str | None = None,
) -> list[LeadContactRead]:
    offset = max(0, offset)
    normalized_review_filter = _normalize_string(review_filter)
    normalized_category_filter = _normalize_string(category_filter)
    uses_python_filter = bool(
        (normalized_review_filter and normalized_review_filter != "all")
        or (normalized_category_filter and normalized_category_filter != "all")
    )
    statement = (
        select(LeadContact)
        .options(
            selectinload(LeadContact.conversations),
            selectinload(LeadContact.messages),
            selectinload(LeadContact.scores),
            selectinload(LeadContact.decisions),
        )
        .order_by(LeadContact.last_message_at.desc().nullslast(), LeadContact.updated_at.desc())
    )
    if client_id:
        statement = statement.where(LeadContact.client_id == client_id)
    if location_id:
        statement = statement.where(LeadContact.location_id == location_id)
    if not uses_python_filter:
        statement = statement.offset(offset).limit(limit)
        return [_build_contact_read(contact) for contact in db.scalars(statement).all()]

    contacts = db.scalars(statement).all()
    filtered_contacts = [
        contact
        for contact in contacts
        if _matches_review_filter(contact, normalized_review_filter)
        and _matches_category_filter(contact, normalized_category_filter)
    ]
    return [_build_contact_read(contact) for contact in filtered_contacts[offset : offset + limit]]


def get_lead_review_summary(
    db: Session,
    client_id: int | None = None,
    location_id: str | None = None,
) -> LeadReviewSummary:
    statement = (
        select(LeadContact)
        .options(selectinload(LeadContact.scores), selectinload(LeadContact.decisions))
        .order_by(LeadContact.last_message_at.desc().nullslast(), LeadContact.updated_at.desc())
    )
    if client_id:
        statement = statement.where(LeadContact.client_id == client_id)
    if location_id:
        statement = statement.where(LeadContact.location_id == location_id)

    summary = LeadReviewSummary()
    for contact in db.scalars(statement).all():
        summary.total += 1

        auto_category = _auto_category(contact)
        feedback = _latest_feedback_decision(contact)
        corrected_category = _feedback_corrected_category(feedback)
        reviewed = _is_feedback_reviewed(feedback)

        if auto_category:
            summary.scored += 1
            summary.categories[auto_category] = summary.categories.get(auto_category, 0) + 1
        else:
            summary.no_score += 1

        if corrected_category:
            summary.corrected_categories[corrected_category] = (
                summary.corrected_categories.get(corrected_category, 0) + 1
            )

        if reviewed:
            summary.reviewed += 1
            if _review_is_agreed(contact):
                summary.agreed += 1
            if _review_is_corrected(contact):
                summary.corrected += 1
            if auto_category == "agendado" and corrected_category and corrected_category != "agendado":
                summary.appointment_false_positive += 1
            if auto_category != "agendado" and corrected_category == "agendado":
                summary.appointment_missed += 1
        else:
            summary.pending_review += 1

    return summary


def get_lead(db: Session, lead_id: int) -> LeadContactDetailRead:
    return _build_contact_detail_read(_load_contact_with_children(db, lead_id))


def record_lead_feedback(
    db: Session,
    lead_id: int,
    payload: LeadFeedbackRequest,
    reviewer: dict[str, Any] | None = None,
) -> LeadContactDetailRead:
    classification_feedback = _normalize_string(payload.classification_feedback)
    appointment_feedback = _normalize_string(payload.appointment_feedback)
    corrected_category = _normalize_string(payload.corrected_category)
    note = _normalize_string(payload.note)

    if classification_feedback and classification_feedback not in _CLASSIFICATION_FEEDBACK_VALUES:
        raise LeadServiceError("Invalid classification feedback value.")
    if appointment_feedback and appointment_feedback not in _APPOINTMENT_FEEDBACK_VALUES:
        raise LeadServiceError("Invalid appointment feedback value.")
    if corrected_category and corrected_category not in _CORRECTED_CATEGORY_VALUES:
        raise LeadServiceError("Invalid corrected category value.")
    if not classification_feedback and not appointment_feedback and not corrected_category and not note:
        raise LeadServiceError("Feedback requires at least one value.")

    contact = _load_contact_with_children(db, lead_id)
    latest_conversation = _latest_conversation(contact)
    latest_score = sorted(contact.scores, key=lambda item: item.created_at, reverse=True)
    reviewer = reviewer or {}

    decision = AgentDecision(
        client_id=contact.client_id,
        lead_contact_id=contact.id,
        lead_conversation_id=latest_conversation.id if latest_conversation else None,
        decision_type="human_feedback",
        action="reviewed_lead_classification",
        confidence=1,
        reason=note,
        input_payload={
            "reviewer_sub": reviewer.get("sub"),
            "reviewer_email": reviewer.get("email"),
            "score_id": latest_score[0].id if latest_score else None,
            "score_category": latest_score[0].category if latest_score else None,
            "score_value": latest_score[0].score if latest_score else None,
        },
        output_payload={
            "classification_feedback": classification_feedback,
            "appointment_feedback": appointment_feedback,
            "corrected_category": corrected_category,
        },
        sources=[{"type": "human_review", "surface": "leads_detail"}],
    )
    db.add(decision)
    db.commit()

    hydrated = _load_contact_with_children(db, contact.id)
    return _build_contact_detail_read(hydrated)


def score_lead(db: Session, lead_id: int) -> LeadContactRead:
    settings = get_settings()
    contact = _load_contact_with_children(db, lead_id)
    result = _calculate_rules_score(contact)

    score = LeadScore(
        client_id=contact.client_id,
        lead_contact_id=contact.id,
        lead_conversation_id=result["latest_conversation_id"],
        score=result["score"],
        category=result["category"],
        confidence=result["confidence"],
        summary=result["summary"],
        reasons=result["reasons"],
        objections=result["objections"],
        next_best_action=result["next_best_action"],
        model_version="rules-only-v1",
        rules_version=settings.LEAD_AGENT_RULES_VERSION,
        raw_payload={
            "matched_signals": result["matched_signals"],
            "appointment_detected": result["appointment_detected"],
            "text_length": result["text_length"],
            "dry_run": settings.LEAD_AGENT_DRY_RUN,
        },
    )
    db.add(score)
    db.flush()

    decision = AgentDecision(
        client_id=contact.client_id,
        lead_contact_id=contact.id,
        lead_conversation_id=result["latest_conversation_id"],
        decision_type="scoring",
        action="calculated_rules_only_score",
        confidence=result["confidence"],
        reason="Score calculado con reglas deterministicas en modo dry_run. No se enviaron alertas ni mensajes.",
        input_payload={
            "provider": contact.provider,
            "location_id": contact.location_id,
            "score_id": score.id,
        },
        output_payload={
            "score": result["score"],
            "category": result["category"],
            "reasons_count": len(result["reasons"]),
            "objections": result["objections"],
        },
        sources=[],
    )
    db.add(decision)
    db.commit()

    hydrated = _load_contact_with_children(db, contact.id)
    return _build_contact_read(hydrated)


def score_leads_for_source(
    db: Session,
    client_id: int,
    location_id: str | None = None,
    limit: int = 50,
) -> LeadScoreBatchResponse:
    limit = max(1, min(limit, 100))
    statement = (
        select(LeadContact.id)
        .where(LeadContact.client_id == client_id)
        .order_by(LeadContact.last_message_at.desc().nullslast(), LeadContact.updated_at.desc())
        .limit(limit)
    )
    if location_id:
        statement = statement.where(LeadContact.location_id == location_id)

    lead_ids = list(db.scalars(statement).all())
    results: list[LeadContactRead] = []
    errors: list[str] = []
    for lead_id in lead_ids:
        try:
            results.append(score_lead(db, lead_id))
        except LeadServiceError as exc:
            errors.append(str(exc))

    return LeadScoreBatchResponse(
        client_id=client_id,
        location_id=location_id,
        scored_count=len(results),
        failed_count=len(errors),
        results=results,
        errors=errors,
    )


def list_lead_sources(db: Session) -> list[LeadSourceRead]:
    settings = get_settings()
    configured_integrations = _configured_ghl_integrations(settings)
    configured_location_ids = _configured_ghl_location_ids(settings)
    configured_location_id_set = set(configured_location_ids)
    token_by_location = {
        str(item["location_id"]): _normalize_string(item.get("token"))
        for item in configured_integrations
    }
    configured_client = _resolve_default_lead_client(db)
    configured_summaries = {
        location_id: _fetch_ghl_location_summary(location_id, token_by_location.get(location_id))
        for location_id in configured_location_ids
    }
    configured_can_sync = bool(configured_location_ids and configured_client)

    rows = db.execute(
        select(
            LeadContact.location_id,
            LeadContact.client_id,
            func.count(LeadContact.id),
            func.max(LeadContact.last_message_at),
        )
        .where(LeadContact.location_id.is_not(None))
        .group_by(LeadContact.location_id, LeadContact.client_id)
    ).all()

    sources: dict[str, LeadSourceRead] = {}
    for location_id, client_id, leads_count, last_synced_at in rows:
        location_key = str(location_id)
        is_configured = location_key in configured_location_id_set
        display_name = _location_display_name(
            location_key,
            configured_summaries.get(location_key) if is_configured else None,
        )
        sources[location_key] = LeadSourceRead(
            id=f"ghl:{location_key}",
            provider="ghl",
            client_id=int(client_id),
            location_id=location_key,
            display_name=display_name,
            can_sync=is_configured and configured_can_sync and bool(token_by_location.get(location_key)),
            synced=True,
            leads_count=int(leads_count or 0),
            last_synced_at=last_synced_at,
            status="sincronizable" if is_configured else "solo_lectura",
        )

    if configured_can_sync and configured_client:
        for configured_location_id in configured_location_ids:
            existing = sources.get(configured_location_id)
            sources[configured_location_id] = LeadSourceRead(
                id=f"ghl:{configured_location_id}",
                provider="ghl",
                client_id=existing.client_id if existing else configured_client.id,
                location_id=configured_location_id,
                display_name=_location_display_name(
                    configured_location_id,
                    configured_summaries.get(configured_location_id),
                ),
                can_sync=bool(token_by_location.get(configured_location_id)),
                synced=existing.synced if existing else False,
                leads_count=existing.leads_count if existing else 0,
                last_synced_at=existing.last_synced_at if existing else None,
                status="sincronizable" if token_by_location.get(configured_location_id) else "sin_token",
            )

    return sorted(
        sources.values(),
        key=lambda item: (not item.can_sync, not item.synced, item.display_name.lower()),
    )


def _safe_export_filename(value: str | None, fallback: str) -> str:
    normalized = unicodedata.normalize("NFKD", value or "")
    ascii_value = normalized.encode("ascii", "ignore").decode("ascii")
    safe = "".join(char.lower() if char.isalnum() else "-" for char in ascii_value)
    safe = "-".join(part for part in safe.split("-") if part)
    return (safe[:80] or fallback).strip("-")


def _json_export_default(value: Any) -> str:
    if isinstance(value, datetime):
        return value.isoformat()
    return str(value)


def _payload_datetime_iso(payload: dict[str, Any], *keys: str) -> str | None:
    parsed = _parse_datetime(_first_value(payload, *keys))
    if parsed:
        return parsed.isoformat()
    return _normalize_string(_first_value(payload, *keys))


def _conversation_cursor(conversation: dict[str, Any]) -> Any:
    sort_value = conversation.get("sort")
    if isinstance(sort_value, list) and sort_value:
        return sort_value[0]
    return _first_value(conversation, "lastMessageDate", "dateUpdated", "dateAdded")


def _fetch_ghl_conversation_page(
    client: httpx.Client,
    location_id: str,
    token: str,
    cursor: Any,
    limit: int,
) -> dict[str, Any]:
    settings = get_settings()
    params: dict[str, Any] = {
        "locationId": location_id,
        "limit": limit,
        "sort": "desc",
        "sortBy": "last_message_date",
    }
    if cursor:
        params["startAfterDate"] = cursor
    response = client.get(
        f"{settings.GHL_API_BASE_URL.rstrip('/')}/conversations/search",
        headers=_ghl_headers(token),
        params=params,
    )
    response.raise_for_status()
    payload = response.json()
    return payload if isinstance(payload, dict) else {}


def _message_sort_value(message: dict[str, Any]) -> datetime:
    return (
        _parse_datetime(_first_value(message, "dateAdded", "createdAt", "timestamp", "dateUpdated"))
        or datetime.min.replace(tzinfo=timezone.utc)
    )


def _fetch_ghl_message_page(
    client: httpx.Client,
    conversation_id: str,
    token: str,
    cursor: str | None,
    limit: int,
) -> dict[str, Any]:
    settings = get_settings()
    params: dict[str, Any] = {"limit": limit}
    if cursor:
        params["lastMessageId"] = cursor
    response = client.get(
        f"{settings.GHL_API_BASE_URL.rstrip('/')}/conversations/{conversation_id}/messages",
        headers=_ghl_headers(token),
        params=params,
    )
    response.raise_for_status()
    payload = response.json()
    return payload if isinstance(payload, dict) else {}


def _fetch_all_ghl_conversation_messages(
    client: httpx.Client,
    conversation_id: str | None,
    token: str,
) -> list[dict[str, Any]]:
    normalized_conversation_id = _normalize_string(conversation_id)
    if not normalized_conversation_id:
        return []

    messages: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    cursor: str | None = None

    while len(messages) < _EXPORT_MAX_MESSAGES_PER_CONVERSATION:
        payload = _fetch_ghl_message_page(
            client,
            normalized_conversation_id,
            token,
            cursor,
            min(_EXPORT_MESSAGE_PAGE_SIZE, _EXPORT_MAX_MESSAGES_PER_CONVERSATION - len(messages)),
        )
        container = payload.get("messages")
        if not isinstance(container, dict):
            break
        page_items = container.get("messages")
        if not isinstance(page_items, list) or not page_items:
            break

        added_count = 0
        for item in page_items:
            if not isinstance(item, dict):
                continue
            message_id = _normalize_string(_first_value(item, "id", "messageId"))
            dedupe_key = message_id or f"row:{len(messages)}"
            if dedupe_key in seen_ids:
                continue
            seen_ids.add(dedupe_key)
            messages.append(item)
            added_count += 1

        next_cursor = _normalize_string(container.get("lastMessageId"))
        if not container.get("nextPage") or not next_cursor or next_cursor == cursor or added_count == 0:
            break
        cursor = next_cursor

    return sorted(messages, key=_message_sort_value)


def _latest_export_feedback(contact: LeadContact) -> dict[str, Any] | None:
    feedback = _latest_feedback_decision(contact)
    if not feedback:
        return None
    output = feedback.output_payload or {}
    return {
        "classification_feedback": _normalize_string(output.get("classification_feedback")),
        "appointment_feedback": _normalize_string(output.get("appointment_feedback")),
        "corrected_category": _normalize_string(output.get("corrected_category")),
        "note": feedback.reason,
        "created_at": feedback.created_at,
    }


def _qualification_snapshot(contact: LeadContact) -> dict[str, Any]:
    score = _latest_score(contact)
    return {
        "score": score.score if score else None,
        "category": score.category if score else None,
        "confidence": score.confidence if score else None,
        "summary": score.summary if score else None,
        "reasons": score.reasons if score else [],
        "objections": score.objections if score else [],
        "next_best_action": score.next_best_action if score else None,
        "model_version": score.model_version if score else None,
        "rules_version": score.rules_version if score else None,
        "scored_at": score.created_at if score else None,
        "feedback": _latest_export_feedback(contact),
    }


def _stored_qualification_indexes(
    db: Session,
    client_id: int,
    location_id: str,
) -> tuple[dict[str, dict[str, Any]], dict[str, dict[str, Any]], dict[str, dict[str, Any]]]:
    statement = (
        select(LeadContact)
        .options(
            selectinload(LeadContact.conversations),
            selectinload(LeadContact.scores),
            selectinload(LeadContact.decisions),
        )
        .where(
            LeadContact.client_id == client_id,
            LeadContact.location_id == location_id,
        )
    )
    by_contact_id: dict[str, dict[str, Any]] = {}
    by_phone: dict[str, dict[str, Any]] = {}
    by_conversation_id: dict[str, dict[str, Any]] = {}

    for contact in db.scalars(statement).all():
        snapshot = _qualification_snapshot(contact)
        if contact.external_contact_id:
            by_contact_id[contact.external_contact_id] = snapshot
        if contact.phone:
            by_phone[contact.phone] = snapshot
        for conversation in contact.conversations:
            if conversation.external_conversation_id:
                by_conversation_id[conversation.external_conversation_id] = snapshot

    return by_contact_id, by_phone, by_conversation_id


def _qualification_for_export(
    conversation: dict[str, Any],
    by_contact_id: dict[str, dict[str, Any]],
    by_phone: dict[str, dict[str, Any]],
    by_conversation_id: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    conversation_id = _normalize_string(_first_value(conversation, "id", "conversationId"))
    contact_id = _normalize_string(_first_value(conversation, "contactId", "contact_id"))
    phone = _normalize_string(conversation.get("phone"))

    if conversation_id and conversation_id in by_conversation_id:
        return by_conversation_id[conversation_id]
    if contact_id and contact_id in by_contact_id:
        return by_contact_id[contact_id]
    if phone and phone in by_phone:
        return by_phone[phone]
    return {
        "score": None,
        "category": None,
        "confidence": None,
        "summary": None,
        "reasons": [],
        "objections": [],
        "next_best_action": None,
        "model_version": None,
        "rules_version": None,
        "scored_at": None,
        "feedback": None,
    }


def _export_message_payload(message: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": _normalize_string(_first_value(message, "id", "messageId")),
        "conversation_id": _normalize_string(_first_value(message, "conversationId", "conversation_id")),
        "contact_id": _normalize_string(_first_value(message, "contactId", "contact_id")),
        "direction": _normalize_string(_first_value(message, "direction", "messageDirection")),
        "message_type": _normalize_string(_first_value(message, "messageType", "type")),
        "content_type": _normalize_string(message.get("contentType")),
        "sender_type": _normalize_string(_first_value(message, "senderType", "sender_type")),
        "source": _normalize_string(message.get("source")),
        "status": _normalize_string(message.get("status")),
        "body": _normalize_string(_first_value(message, "body", "message", "text")),
        "created_at": _payload_datetime_iso(message, "dateAdded", "createdAt", "timestamp"),
        "updated_at": _payload_datetime_iso(message, "dateUpdated", "updatedAt"),
        "raw_payload": message,
    }


def _export_conversation_payload(
    conversation: dict[str, Any],
    messages: list[dict[str, Any]],
    qualification: dict[str, Any],
    location_id: str,
) -> dict[str, Any]:
    conversation_id = _normalize_string(_first_value(conversation, "id", "conversationId"))
    contact_id = _normalize_string(_first_value(conversation, "contactId", "contact_id"))
    exported_messages = [_export_message_payload(message) for message in messages]
    return {
        "provider": "ghl",
        "location_id": location_id,
        "contact": {
            "id": contact_id,
            "name": _normalize_string(
                _first_value(conversation, "fullName", "contactName", "companyName")
            ),
            "phone": _normalize_string(conversation.get("phone")),
            "email": _normalize_string(conversation.get("email")),
            "tags": _normalize_tags(conversation.get("tags")),
            "company_name": _normalize_string(conversation.get("companyName")),
        },
        "conversation": {
            "id": conversation_id,
            "channel": _normalize_string(_first_value(conversation, "type", "channel")),
            "status": _normalize_string(conversation.get("status")),
            "last_message_body": _normalize_string(conversation.get("lastMessageBody")),
            "last_message_direction": _normalize_string(conversation.get("lastMessageDirection")),
            "last_message_type": _normalize_string(conversation.get("lastMessageType")),
            "last_message_at": _payload_datetime_iso(conversation, "lastMessageDate"),
            "created_at": _payload_datetime_iso(conversation, "dateAdded"),
            "updated_at": _payload_datetime_iso(conversation, "dateUpdated"),
            "unread_count": conversation.get("unreadCount"),
            "message_count": len(exported_messages),
        },
        "qualification": qualification,
        "messages": exported_messages,
        "raw_payload": conversation,
    }


def _xlsx_column_name(index: int) -> str:
    name = ""
    while index:
        index, remainder = divmod(index - 1, 26)
        name = chr(65 + remainder) + name
    return name


def _xlsx_cell(value: Any, row_index: int, column_index: int) -> str:
    cell_ref = f"{_xlsx_column_name(column_index)}{row_index}"
    if value is None:
        value = ""
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return f'<c r="{cell_ref}"><v>{value}</v></c>'
    text = xml_escape(str(value))
    preserve = ' xml:space="preserve"' if text.strip() != text else ""
    return f'<c r="{cell_ref}" t="inlineStr"><is><t{preserve}>{text}</t></is></c>'


def _build_xlsx(rows: list[list[Any]]) -> bytes:
    sheet_rows = []
    for row_index, row in enumerate(rows, start=1):
        cells = "".join(_xlsx_cell(value, row_index, column_index) for column_index, value in enumerate(row, start=1))
        sheet_rows.append(f'<row r="{row_index}">{cells}</row>')

    sheet_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        f"<sheetData>{''.join(sheet_rows)}</sheetData>"
        "</worksheet>"
    )
    workbook_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
        '<sheets><sheet name="Resumen" sheetId="1" r:id="rId1"/></sheets>'
        "</workbook>"
    )
    workbook_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" '
        'Target="worksheets/sheet1.xml"/>'
        "</Relationships>"
    )
    root_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
        'Target="xl/workbook.xml"/>'
        "</Relationships>"
    )
    content_types = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/xl/workbook.xml" '
        'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        '<Override PartName="/xl/worksheets/sheet1.xml" '
        'ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
        "</Types>"
    )

    buffer = BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as workbook:
        workbook.writestr("[Content_Types].xml", content_types)
        workbook.writestr("_rels/.rels", root_rels)
        workbook.writestr("xl/workbook.xml", workbook_xml)
        workbook.writestr("xl/_rels/workbook.xml.rels", workbook_rels)
        workbook.writestr("xl/worksheets/sheet1.xml", sheet_xml)
    return buffer.getvalue()


def _summary_row(record: dict[str, Any]) -> list[Any]:
    contact = record["contact"]
    conversation = record["conversation"]
    qualification = record["qualification"]
    latest_body = conversation.get("last_message_body") or ""
    return [
        contact.get("name"),
        contact.get("phone"),
        contact.get("email"),
        contact.get("id"),
        conversation.get("id"),
        conversation.get("channel"),
        conversation.get("last_message_at"),
        conversation.get("message_count"),
        qualification.get("score"),
        qualification.get("category"),
        qualification.get("summary"),
        latest_body[:500],
    ]


def export_ghl_conversations_archive(
    db: Session,
    client_id: int,
    location_id: str | None = None,
    max_conversations: int = _EXPORT_MAX_CONVERSATIONS,
) -> tuple[bytes, str]:
    settings = get_settings()
    configured_location_ids = _configured_ghl_location_ids(settings)
    export_location_id = _normalize_string(location_id) or _default_ghl_location_id(settings)
    export_token = _ghl_token_for_location(export_location_id, settings)
    if not export_token or not export_location_id:
        raise LeadServiceError("Grow Level credentials are not configured.")
    if configured_location_ids and export_location_id not in configured_location_ids:
        raise LeadServiceError("Esta subcuenta no esta configurada para exportacion.")

    client_record = db.get(Client, client_id)
    if client_record is None:
        raise LeadServiceError("Client not found for lead export.")

    max_conversations = max(1, min(max_conversations, _EXPORT_MAX_CONVERSATIONS))
    location_summary = _fetch_ghl_location_summary(export_location_id, export_token)
    location_name = _location_display_name(export_location_id, location_summary)
    by_contact_id, by_phone, by_conversation_id = _stored_qualification_indexes(
        db,
        client_id,
        export_location_id,
    )

    exported_at = datetime.now(timezone.utc)
    metadata: dict[str, Any] = {
        "provider": "ghl",
        "client_id": client_id,
        "client_name": client_record.name,
        "location_id": export_location_id,
        "location_name": location_name,
        "exported_at": exported_at,
        "format_version": "lead-conversations-export-v1",
        "max_conversations": max_conversations,
        "total_available": None,
        "total_exported": 0,
        "total_messages": 0,
        "errors": [],
    }
    summary_rows: list[list[Any]] = [
        [
            "contact_name",
            "phone",
            "email",
            "contact_id",
            "conversation_id",
            "channel",
            "last_message_at",
            "message_count",
            "score",
            "category",
            "score_summary",
            "last_message_preview",
        ]
    ]
    jsonl_buffer = StringIO()
    url = f"{settings.GHL_API_BASE_URL.rstrip('/')}/conversations/search"
    cursor: Any = None
    seen_conversation_ids: set[str] = set()

    try:
        with httpx.Client(timeout=60) as http_client:
            while metadata["total_exported"] < max_conversations:
                params: dict[str, Any] = {
                    "locationId": export_location_id,
                    "limit": min(
                        _EXPORT_CONVERSATION_PAGE_SIZE,
                        max_conversations - int(metadata["total_exported"]),
                    ),
                    "sort": "desc",
                    "sortBy": "last_message_date",
                }
                if cursor:
                    params["startAfterDate"] = cursor

                response = http_client.get(url, headers=_ghl_headers(export_token), params=params)
                response.raise_for_status()
                payload = response.json()
                if isinstance(payload, dict) and metadata["total_available"] is None:
                    metadata["total_available"] = payload.get("total")
                conversations = payload.get("conversations") if isinstance(payload, dict) else []
                if not isinstance(conversations, list) or not conversations:
                    break

                added_count = 0
                next_cursor = None
                for conversation in conversations:
                    if not isinstance(conversation, dict):
                        continue
                    conversation_id = _normalize_string(_first_value(conversation, "id", "conversationId"))
                    dedupe_key = conversation_id or f"row:{metadata['total_exported']}"
                    if dedupe_key in seen_conversation_ids:
                        continue
                    seen_conversation_ids.add(dedupe_key)
                    next_cursor = _conversation_cursor(conversation)

                    try:
                        messages = _fetch_all_ghl_conversation_messages(
                            http_client,
                            conversation_id,
                            export_token,
                        )
                    except httpx.HTTPError as exc:
                        messages = []
                        metadata["errors"].append(
                            {
                                "conversation_id": conversation_id,
                                "error": str(exc),
                            }
                        )

                    qualification = _qualification_for_export(
                        conversation,
                        by_contact_id,
                        by_phone,
                        by_conversation_id,
                    )
                    record = _export_conversation_payload(
                        conversation,
                        messages,
                        qualification,
                        export_location_id,
                    )
                    jsonl_buffer.write(
                        json.dumps(record, ensure_ascii=False, default=_json_export_default)
                    )
                    jsonl_buffer.write("\n")
                    summary_rows.append(_summary_row(record))
                    metadata["total_exported"] = int(metadata["total_exported"]) + 1
                    metadata["total_messages"] = int(metadata["total_messages"]) + len(messages)
                    added_count += 1

                    if metadata["total_exported"] >= max_conversations:
                        break

                if not next_cursor or next_cursor == cursor or added_count == 0:
                    break
                cursor = next_cursor
    except httpx.HTTPError as exc:
        raise LeadServiceError(f"No se pudo exportar conversaciones de Grow Level: {exc}") from exc

    slug = _safe_export_filename(location_name, "ghl-location")
    date_slug = exported_at.strftime("%Y%m%d-%H%M%S")
    filename = f"{slug}-conversaciones-{date_slug}.zip"
    archive_buffer = BytesIO()
    with zipfile.ZipFile(archive_buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr(
            "metadata.json",
            json.dumps(metadata, ensure_ascii=False, indent=2, default=_json_export_default),
        )
        archive.writestr("conversations.jsonl", jsonl_buffer.getvalue())
        archive.writestr("summary.xlsx", _build_xlsx(summary_rows))

    return archive_buffer.getvalue(), filename


def _bulk_sync_job_read(job: dict[str, Any]) -> LeadBulkSyncJobRead:
    return LeadBulkSyncJobRead(
        job_id=str(job["job_id"]),
        client_id=int(job["client_id"]),
        location_id=_normalize_string(job.get("location_id")),
        status=str(job["status"]),
        total_available=job.get("total_available"),
        imported_conversations=int(job.get("imported_conversations") or 0),
        imported_messages=int(job.get("imported_messages") or 0),
        scored_count=int(job.get("scored_count") or 0),
        failed_count=int(job.get("failed_count") or 0),
        current_batch=int(job.get("current_batch") or 0),
        errors=list(job.get("errors") or []),
        started_at=job["started_at"],
        finished_at=job.get("finished_at"),
    )


def _update_bulk_sync_job(job_id: str, **updates: Any) -> LeadBulkSyncJobRead:
    with _BULK_SYNC_JOBS_LOCK:
        job = _BULK_SYNC_JOBS.get(job_id)
        if not job:
            raise LeadServiceError("Bulk sync job not found.")
        job.update(updates)
        return _bulk_sync_job_read(dict(job))


def get_ghl_bulk_sync_job(job_id: str) -> LeadBulkSyncJobRead:
    with _BULK_SYNC_JOBS_LOCK:
        job = _BULK_SYNC_JOBS.get(job_id)
        if not job:
            raise LeadServiceError("Bulk sync job not found.")
        return _bulk_sync_job_read(dict(job))


def create_ghl_bulk_sync_job(
    client_id: int,
    location_id: str | None = None,
    max_conversations: int = _BULK_SYNC_MAX_CONVERSATIONS,
) -> LeadBulkSyncJobRead:
    settings = get_settings()
    configured_location_ids = _configured_ghl_location_ids(settings)
    sync_location_id = _normalize_string(location_id) or _default_ghl_location_id(settings)
    sync_token = _ghl_token_for_location(sync_location_id, settings)
    if not sync_token or not sync_location_id:
        raise LeadServiceError("Grow Level credentials are not configured.")
    if configured_location_ids and sync_location_id not in configured_location_ids:
        raise LeadServiceError("Esta subcuenta no esta configurada para importacion.")

    with _BULK_SYNC_JOBS_LOCK:
        for existing in _BULK_SYNC_JOBS.values():
            if (
                existing.get("client_id") == client_id
                and existing.get("location_id") == sync_location_id
                and existing.get("status") in {"queued", "running"}
            ):
                return _bulk_sync_job_read(dict(existing))

        job_id = str(uuid4())
        job = {
            "job_id": job_id,
            "client_id": client_id,
            "location_id": sync_location_id,
            "max_conversations": max(1, min(max_conversations, _BULK_SYNC_MAX_CONVERSATIONS)),
            "status": "queued",
            "total_available": None,
            "imported_conversations": 0,
            "imported_messages": 0,
            "scored_count": 0,
            "failed_count": 0,
            "current_batch": 0,
            "errors": [],
            "started_at": datetime.now(timezone.utc),
            "finished_at": None,
        }
        _BULK_SYNC_JOBS[job_id] = job
        return _bulk_sync_job_read(dict(job))


def _append_bulk_sync_error(job_id: str, error: str) -> None:
    with _BULK_SYNC_JOBS_LOCK:
        job = _BULK_SYNC_JOBS.get(job_id)
        if not job:
            return
        errors = list(job.get("errors") or [])
        if len(errors) < 25:
            errors.append(error)
        job["errors"] = errors
        job["failed_count"] = int(job.get("failed_count") or 0) + 1


def _conversation_event_from_ghl(item: dict[str, Any], location_id: str) -> dict[str, Any]:
    conversation_id = item.get("id") or item.get("conversationId")
    return {
        **item,
        "locationId": item.get("locationId") or location_id,
        "conversationId": conversation_id,
        "contactId": item.get("contactId"),
        "body": item.get("lastMessageBody"),
        "dateAdded": item.get("lastMessageDate") or item.get("dateAdded"),
        "fullName": item.get("fullName") or item.get("contactName"),
        "phone": item.get("phone"),
        "email": item.get("email"),
    }


def _message_event_from_ghl(
    message_item: dict[str, Any],
    conversation_item: dict[str, Any],
    location_id: str,
) -> dict[str, Any]:
    conversation_id = conversation_item.get("id") or conversation_item.get("conversationId")
    return {
        **message_item,
        "locationId": message_item.get("locationId") or location_id,
        "conversationId": message_item.get("conversationId") or conversation_id,
        "contactId": message_item.get("contactId") or conversation_item.get("contactId"),
        "messageId": message_item.get("id") or message_item.get("messageId"),
        "body": _normalize_string(_first_value(message_item, "body", "message", "text")),
        "dateAdded": message_item.get("dateAdded") or message_item.get("createdAt"),
        "fullName": conversation_item.get("fullName") or conversation_item.get("contactName"),
        "phone": conversation_item.get("phone"),
        "email": conversation_item.get("email"),
        "direction": message_item.get("direction"),
        "messageType": message_item.get("messageType") or message_item.get("type"),
        "source": conversation_item.get("source"),
    }


def run_ghl_bulk_sync_job(job_id: str) -> None:
    with _BULK_SYNC_JOBS_LOCK:
        raw_job = _BULK_SYNC_JOBS.get(job_id)
        if not raw_job or raw_job.get("status") != "queued":
            return
        raw_job["status"] = "running"
        job = _bulk_sync_job_read(dict(raw_job))

    settings = get_settings()
    sync_location_id = _normalize_string(job.location_id)
    sync_token = _ghl_token_for_location(sync_location_id, settings)
    if not sync_token or not sync_location_id:
        _update_bulk_sync_job(
            job_id,
            status="failed",
            finished_at=datetime.now(timezone.utc),
            errors=["Grow Level credentials are not configured."],
        )
        return

    cursor: Any = None
    seen_conversation_ids: set[str] = set()

    try:
        with SessionLocal() as db, httpx.Client(timeout=60) as http_client:
            if db.get(Client, job.client_id) is None:
                raise LeadServiceError("Client not found for lead import.")

            while True:
                with _BULK_SYNC_JOBS_LOCK:
                    raw_job = _BULK_SYNC_JOBS.get(job_id, {})
                    max_conversations = int(raw_job.get("max_conversations") or _BULK_SYNC_MAX_CONVERSATIONS)
                remaining = max_conversations - int(get_ghl_bulk_sync_job(job_id).imported_conversations)
                if remaining <= 0:
                    break

                payload = _fetch_ghl_conversation_page(
                    http_client,
                    sync_location_id,
                    sync_token,
                    cursor,
                    min(_BULK_SYNC_CONVERSATION_PAGE_SIZE, remaining),
                )
                current_job = get_ghl_bulk_sync_job(job_id)
                if current_job.total_available is None:
                    _update_bulk_sync_job(job_id, total_available=payload.get("total"))

                conversations = payload.get("conversations") if isinstance(payload, dict) else []
                if not isinstance(conversations, list) or not conversations:
                    break

                next_cursor = None
                added_count = 0
                page_contact_ids: set[int] = set()
                for item in conversations:
                    if not isinstance(item, dict):
                        continue
                    conversation_id = _normalize_string(_first_value(item, "id", "conversationId"))
                    dedupe_key = conversation_id or f"row:{get_ghl_bulk_sync_job(job_id).imported_conversations}"
                    if dedupe_key in seen_conversation_ids:
                        continue
                    seen_conversation_ids.add(dedupe_key)
                    next_cursor = _conversation_cursor(item)

                    try:
                        conversation_result = ingest_ghl_event(
                            db,
                            {"event": _conversation_event_from_ghl(item, sync_location_id)},
                            client_id=job.client_id,
                        )
                        page_contact_ids.add(conversation_result.contact.id)

                        messages = _fetch_all_ghl_conversation_messages(http_client, conversation_id, sync_token)
                        imported_messages = 0
                        for message_item in messages:
                            message_event = _message_event_from_ghl(message_item, item, sync_location_id)
                            if not _normalize_string(message_event.get("body")):
                                continue
                            message_result = ingest_ghl_event(
                                db,
                                {"event": message_event},
                                client_id=job.client_id,
                            )
                            page_contact_ids.add(message_result.contact.id)
                            imported_messages += 1

                        current = get_ghl_bulk_sync_job(job_id)
                        _update_bulk_sync_job(
                            job_id,
                            imported_conversations=current.imported_conversations + 1,
                            imported_messages=current.imported_messages + imported_messages,
                        )
                        added_count += 1
                    except Exception as exc:  # noqa: BLE001 - background job must keep moving.
                        _append_bulk_sync_error(job_id, str(exc))

                scored_count = get_ghl_bulk_sync_job(job_id).scored_count
                for contact_id in sorted(page_contact_ids):
                    try:
                        score_lead(db, contact_id)
                        scored_count += 1
                    except Exception as exc:  # noqa: BLE001 - keep importing other contacts.
                        _append_bulk_sync_error(job_id, f"Scoring lead {contact_id}: {exc}")

                current = get_ghl_bulk_sync_job(job_id)
                _update_bulk_sync_job(
                    job_id,
                    scored_count=scored_count,
                    current_batch=current.current_batch + 1,
                )

                if not next_cursor or next_cursor == cursor or added_count == 0:
                    break
                cursor = next_cursor

        _update_bulk_sync_job(job_id, status="completed", finished_at=datetime.now(timezone.utc))
    except Exception as exc:  # noqa: BLE001 - job status is the user-facing contract.
        _append_bulk_sync_error(job_id, str(exc))
        _update_bulk_sync_job(job_id, status="failed", finished_at=datetime.now(timezone.utc))


def _stored_message_payload(message: LeadMessage) -> dict[str, Any]:
    return {
        "id": message.external_message_id,
        "conversation_id": (
            message.conversation.external_conversation_id
            if message.conversation
            else None
        ),
        "contact_id": message.contact.external_contact_id if message.contact else None,
        "direction": message.direction,
        "message_type": message.message_type,
        "sender_type": message.sender_type,
        "body": message.body,
        "created_at": message.sent_at or message.created_at,
        "raw_payload": message.raw_payload,
    }


def _stored_conversation_payload(
    contact: LeadContact,
    conversation: LeadConversation | None,
    messages: list[LeadMessage],
    qualification: dict[str, Any],
) -> dict[str, Any]:
    latest_message = messages[-1] if messages else None
    return {
        "provider": contact.provider,
        "location_id": contact.location_id,
        "contact": {
            "id": contact.external_contact_id,
            "name": contact.full_name or "Lead sin nombre",
            "phone": contact.phone,
            "email": contact.email,
            "tags": contact.tags or [],
            "source": contact.source,
        },
        "conversation": {
            "id": conversation.external_conversation_id if conversation else None,
            "channel": conversation.channel if conversation else None,
            "status": conversation.status if conversation else None,
            "last_message_body": (
                conversation.last_message_body
                if conversation and conversation.last_message_body
                else latest_message.body if latest_message else None
            ),
            "last_message_at": (
                conversation.last_message_at
                if conversation and conversation.last_message_at
                else contact.last_message_at
            ),
            "created_at": conversation.created_at if conversation else contact.created_at,
            "updated_at": conversation.updated_at if conversation else contact.updated_at,
            "unread_count": conversation.unread_count if conversation else 0,
            "message_count": len(messages),
        },
        "qualification": qualification,
        "messages": [_stored_message_payload(message) for message in messages],
    }


def export_stored_ghl_conversations_archive(
    db: Session,
    client_id: int,
    location_id: str | None = None,
) -> tuple[bytes, str]:
    normalized_location_id = _normalize_string(location_id)
    client_record = db.get(Client, client_id)
    if client_record is None:
        raise LeadServiceError("Client not found for stored lead export.")

    statement = (
        select(LeadContact)
        .options(
            selectinload(LeadContact.conversations).selectinload(LeadConversation.messages),
            selectinload(LeadContact.messages).selectinload(LeadMessage.conversation),
            selectinload(LeadContact.messages).selectinload(LeadMessage.contact),
            selectinload(LeadContact.scores),
            selectinload(LeadContact.decisions),
        )
        .where(LeadContact.client_id == client_id)
        .order_by(LeadContact.last_message_at.desc().nullslast(), LeadContact.updated_at.desc())
    )
    if normalized_location_id:
        statement = statement.where(LeadContact.location_id == normalized_location_id)

    contacts = list(db.scalars(statement).all())
    if not contacts:
        raise LeadServiceError("No hay conversaciones guardadas para exportar en esta subcuenta.")

    exported_at = datetime.now(timezone.utc)
    location_label = normalized_location_id or "todas-las-subcuentas"
    metadata: dict[str, Any] = {
        "provider": "ghl",
        "source": "database",
        "client_id": client_id,
        "client_name": client_record.name,
        "location_id": normalized_location_id,
        "exported_at": exported_at,
        "format_version": "lead-conversations-export-v1",
        "total_contacts": len(contacts),
        "total_exported": 0,
        "total_messages": 0,
    }
    summary_rows: list[list[Any]] = [
        [
            "contact_name",
            "phone",
            "email",
            "contact_id",
            "conversation_id",
            "channel",
            "last_message_at",
            "message_count",
            "score",
            "category",
            "score_summary",
            "last_message_preview",
        ]
    ]
    jsonl_buffer = StringIO()

    for contact in contacts:
        qualification = _qualification_snapshot(contact)
        conversations = sorted(
            contact.conversations,
            key=lambda item: item.last_message_at or item.updated_at or item.created_at,
            reverse=True,
        )
        if not conversations:
            messages = _sorted_messages(contact)
            record = _stored_conversation_payload(contact, None, messages, qualification)
            jsonl_buffer.write(json.dumps(record, ensure_ascii=False, default=_json_export_default))
            jsonl_buffer.write("\n")
            summary_rows.append(_summary_row(record))
            metadata["total_exported"] += 1
            metadata["total_messages"] += len(messages)
            continue

        contact_messages = list(contact.messages or [])
        for conversation in conversations:
            messages = sorted(
                [
                    message
                    for message in contact_messages
                    if message.lead_conversation_id == conversation.id
                ],
                key=_message_sort_key,
            )
            record = _stored_conversation_payload(contact, conversation, messages, qualification)
            jsonl_buffer.write(json.dumps(record, ensure_ascii=False, default=_json_export_default))
            jsonl_buffer.write("\n")
            summary_rows.append(_summary_row(record))
            metadata["total_exported"] += 1
            metadata["total_messages"] += len(messages)

    slug = _safe_export_filename(client_record.name, "cliente")
    location_slug = _safe_export_filename(location_label, "subcuenta")
    date_slug = exported_at.strftime("%Y%m%d-%H%M%S")
    filename = f"{slug}-{location_slug}-conversaciones-bd-{date_slug}.zip"
    archive_buffer = BytesIO()
    with zipfile.ZipFile(archive_buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr(
            "metadata.json",
            json.dumps(metadata, ensure_ascii=False, indent=2, default=_json_export_default),
        )
        archive.writestr("conversations.jsonl", jsonl_buffer.getvalue())
        archive.writestr("summary.xlsx", _build_xlsx(summary_rows))

    return archive_buffer.getvalue(), filename


def sync_ghl_conversations_sample(
    db: Session,
    client_id: int,
    limit: int = 10,
    location_id: str | None = None,
) -> LeadSyncSampleResponse:
    settings = get_settings()
    configured_location_ids = _configured_ghl_location_ids(settings)
    sync_location_id = _normalize_string(location_id) or _default_ghl_location_id(settings)
    sync_token = _ghl_token_for_location(sync_location_id, settings)
    if not sync_token or not sync_location_id:
        raise LeadServiceError("Grow Level credentials are not configured.")
    if configured_location_ids and sync_location_id not in configured_location_ids:
        raise LeadServiceError("Esta subcuenta no esta configurada para sincronizacion automatica.")

    limit = max(1, min(limit, 25))
    url = f"{settings.GHL_API_BASE_URL.rstrip('/')}/conversations/search"

    try:
        with httpx.Client(timeout=30) as client:
            response = client.get(
                url,
                headers=_ghl_headers(sync_token),
                params={"locationId": sync_location_id, "limit": limit},
            )
            response.raise_for_status()
            payload = response.json()
    except httpx.HTTPError as exc:
        raise LeadServiceError(f"No se pudo leer conversaciones de Grow Level: {exc}") from exc

    conversations = payload.get("conversations") if isinstance(payload, dict) else []
    if not isinstance(conversations, list):
        conversations = []

    results: list[LeadIngestResponse] = []
    errors: list[str] = []
    imported_contact_ids: set[int] = set()
    for item in conversations[:limit]:
        if not isinstance(item, dict):
            continue
        conversation_id = item.get("id") or item.get("conversationId")
        event = {
            **item,
            "locationId": item.get("locationId") or sync_location_id,
            "conversationId": conversation_id,
            "contactId": item.get("contactId"),
            "body": item.get("lastMessageBody"),
            "dateAdded": item.get("lastMessageDate") or item.get("dateAdded"),
            "fullName": item.get("fullName") or item.get("contactName"),
            "phone": item.get("phone"),
            "email": item.get("email"),
        }
        try:
            ingest_result = ingest_ghl_event(db, {"event": event}, client_id=client_id)
            results.append(ingest_result)
            imported_contact_ids.add(ingest_result.contact.id)
        except LeadServiceError as exc:
            errors.append(str(exc))
            continue

        for message_item in _fetch_ghl_conversation_messages(_normalize_string(conversation_id), sync_token):
            message_body = _normalize_string(_first_value(message_item, "body", "message", "text"))
            if not message_body:
                continue
            message_event = {
                **message_item,
                "locationId": message_item.get("locationId") or sync_location_id,
                "conversationId": message_item.get("conversationId") or conversation_id,
                "contactId": message_item.get("contactId") or item.get("contactId"),
                "messageId": message_item.get("id") or message_item.get("messageId"),
                "body": message_body,
                "dateAdded": message_item.get("dateAdded") or message_item.get("createdAt"),
                "fullName": item.get("fullName") or item.get("contactName"),
                "phone": item.get("phone"),
                "email": item.get("email"),
                "direction": message_item.get("direction"),
                "messageType": message_item.get("messageType") or message_item.get("type"),
                "source": item.get("source"),
            }
            try:
                message_result = ingest_ghl_event(db, {"event": message_event}, client_id=client_id)
                imported_contact_ids.add(message_result.contact.id)
            except LeadServiceError as exc:
                errors.append(str(exc))

    auto_scored_count = 0
    auto_score_failed_count = 0
    for contact_id in sorted(imported_contact_ids):
        try:
            score_lead(db, contact_id)
            auto_scored_count += 1
        except LeadServiceError:
            auto_score_failed_count += 1

    return LeadSyncSampleResponse(
        client_id=client_id,
        location_id=sync_location_id,
        imported_count=len(results),
        failed_count=len(errors),
        auto_scored_count=auto_scored_count,
        auto_score_failed_count=auto_score_failed_count,
        results=results,
        errors=errors,
    )
