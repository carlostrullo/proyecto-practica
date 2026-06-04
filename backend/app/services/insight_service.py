from __future__ import annotations

import json
from datetime import date
from typing import Any

import httpx

from app.core.config import get_settings
from app.models.ad_account import AdAccount
from app.services.meta_service import MetaServiceError


LEAD_ACTION_TYPES = {
    "lead",
    "omni_lead",
    "onsite_conversion.lead",
    "onsite_conversion.lead_grouped",
    "offsite_conversion.fb_pixel_lead",
    "offsite_conversion.fb_pixel_custom.lead",
    "leadgen_grouped",
}

FORM_LEAD_ACTION_TYPES = {
    "leadgen",
    "leadgen_grouped",
    "onsite_conversion.lead_grouped",
    "onsite_conversion.leadgen",
    "onsite_conversion.leadgen_grouped",
}

FORM_LEAD_FALLBACK_ACTION_TYPES = {
    "lead",
    "omni_lead",
    "onsite_conversion.lead",
}

MESSAGE_ACTION_TYPES = {
    "messaging_conversation_started",
    "messaging_conversation_started_7d",
    "omni_messaging_conversation_started_7d",
    "omni_messaging_conversation_started",
    "onsite_conversion.messaging_conversation_started",
    "onsite_conversion.messaging_conversation_started_7d",
}

LINK_CLICK_ACTION_TYPES = {
    "link_click",
    "inline_link_click",
}

FOLLOW_ACTION_TYPES = {
    "follow",
    "omni_follow",
    "ig_follow",
    "ig_follows",
    "ig_profile_follow",
    "instagram_follow",
    "instagram_follows",
    "instagram_followers",
    "instagram_profile_follow",
    "profile_follow",
    "onsite_conversion.follow",
    "onsite_conversion.ig_follow",
    "onsite_conversion.ig_follow_7d",
    "onsite_conversion.ig_profile_follow",
    "onsite_conversion.instagram_follow",
    "onsite_conversion.instagram_follow_7d",
    "onsite_conversion.instagram_follows",
    "onsite_conversion.instagram_followers",
    "onsite_conversion.instagram_profile_follow",
    "onsite_conversion.profile_follow",
}

PROFILE_VISIT_ACTION_TYPES = {
    "profile_visit",
    "profile_visit_7d",
    "profile_visit_view",
    "profile_visit_views",
    "profile_visits",
    "ig_profile_visit",
    "ig_profile_visit_7d",
    "ig_profile_visit_view",
    "ig_profile_visit_views",
    "ig_profile_visits",
    "instagram_profile_visit",
    "instagram_profile_visit_7d",
    "instagram_profile_visit_view",
    "instagram_profile_visit_views",
    "instagram_profile_visits",
    "onsite_conversion.profile_visit",
    "onsite_conversion.profile_visit_7d",
    "onsite_conversion.profile_visit_view",
    "onsite_conversion.profile_visit_views",
    "onsite_conversion.profile_visits",
    "onsite_conversion.ig_profile_visit",
    "onsite_conversion.ig_profile_visit_7d",
    "onsite_conversion.ig_profile_visit_view",
    "onsite_conversion.ig_profile_visit_views",
    "onsite_conversion.ig_profile_visits",
    "onsite_conversion.instagram_profile_visit",
    "onsite_conversion.instagram_profile_visit_7d",
    "onsite_conversion.instagram_profile_visit_view",
    "onsite_conversion.instagram_profile_visit_views",
    "onsite_conversion.instagram_profile_visits",
    "onsite_conversion.instagram_profile_view",
    "onsite_conversion.instagram_profile_views",
}

REACTION_ACTION_TYPES = {
    "post_reaction",
    "like",
}

COMMENT_ACTION_TYPES = {
    "comment",
}

SHARE_ACTION_TYPES = {
    "post",
    "share",
}

SAVE_ACTION_TYPES = {
    "post_save",
    "onsite_conversion.post_save",
}

VIDEO_VIEW_ACTION_TYPES = {
    "video_view",
    "video_view_3s",
}

PURCHASE_ACTION_TYPES = {
    "purchase",
    "omni_purchase",
    "offsite_conversion.fb_pixel_purchase",
    "onsite_conversion.purchase",
}

ENGAGEMENT_ACTION_TYPES = {
    "post_engagement",
    "page_engagement",
    "post_reaction",
    "comment",
    "post",
    "post_save",
    "onsite_conversion.post_save",
    "like",
}

INSIGHT_METRIC_FIELDS = (
    "spend,impressions,reach,clicks,inline_link_clicks,cpm,results,actions,conversions,"
    "cost_per_action_type,cost_per_conversion"
)

RESULT_METRIC_INDICATORS = {
    "messages": (
        "messaging_conversation_started",
        "conversation_started",
        "message_conversation",
    ),
    "leads": (
        "lead",
        "leadgen",
        "lead_grouped",
        "lead_form",
        "formulario",
    ),
    "profile_visits": (
        "profile_visit",
        "profile_visit_view",
        "instagram_profile_visit",
        "instagram_profile_view",
    ),
    "purchases": (
        "purchase",
        "compra",
    ),
    "engagements": (
        "post_engagement",
        "page_engagement",
        "engagement",
        "interaction",
        "interaccion",
    ),
    "followers": (
        "follow",
        "follower",
        "instagram_follow",
        "ig_follow",
        "seguimiento",
    ),
}

ACTIVE_META_STATUS = "ACTIVE"
META_BATCH_SIZE = 50


OBJECTIVE_CONFIG = {
    "messages": {
        "label": "Mensajes",
        "primary_label": "Conversaciones iniciadas",
        "metric_key": "messages",
    },
    "community": {
        "label": "Comunidad",
        "primary_label": "Visitas al perfil de Instagram",
        "metric_key": "profile_visits",
    },
    "leads": {
        "label": "Formularios",
        "primary_label": "Clientes potenciales (formulario)",
        "metric_key": "leads",
    },
    "profile_visits": {
        "label": "Visitas al perfil",
        "primary_label": "Visitas al perfil",
        "metric_key": "profile_visits",
    },
    "sales": {
        "label": "Ventas",
        "primary_label": "Compras",
        "metric_key": "purchases",
    },
    "engagement": {
        "label": "Interaccion",
        "primary_label": "Interacciones",
        "metric_key": "engagements",
    },
    "traffic": {
        "label": "Trafico",
        "primary_label": "Clics en enlace",
        "metric_key": "clicks",
    },
}


def _meta_graph_url(path: str) -> str:
    settings = get_settings()
    return f"https://graph.facebook.com/{settings.META_GRAPH_API_VERSION}/{path.lstrip('/')}"


def _request_meta_json(url: str, params: dict[str, Any]) -> dict[str, Any]:
    with httpx.Client(timeout=30.0) as client:
        response = client.get(url, params=params)

    try:
        payload = response.json()
    except json.JSONDecodeError as exc:
        raise MetaServiceError("Meta respondio con un payload de insights invalido.") from exc

    if response.status_code >= 400 or "error" in payload:
        message = payload.get("error", {}).get("message") or "Meta devolvio un error al consultar insights."
        raise MetaServiceError(message)

    return payload


def _request_meta_json_optional(url: str, params: dict[str, Any]) -> dict[str, Any] | None:
    try:
        return _request_meta_json(url, params)
    except MetaServiceError:
        return None


def _request_meta_pages(path: str, params: dict[str, Any]) -> list[dict[str, Any]]:
    pages: list[dict[str, Any]] = []
    after: str | None = None

    while True:
        page_params = dict(params)
        if after:
            page_params["after"] = after

        payload = _request_meta_json(_meta_graph_url(path), page_params)
        pages.append(payload)

        data = payload.get("data") or []
        after = payload.get("paging", {}).get("cursors", {}).get("after")
        if not after or not data:
            break

    return pages


def _chunked(values: set[str], size: int = META_BATCH_SIZE) -> list[list[str]]:
    ordered_values = sorted(value for value in values if value)
    return [ordered_values[index : index + size] for index in range(0, len(ordered_values), size)]


def _to_float(value: Any) -> float:
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0


def _to_int(value: Any) -> int:
    try:
        return int(float(value or 0))
    except (TypeError, ValueError):
        return 0


def _sum_action_values(actions: list[dict[str, Any]] | None, action_types: set[str]) -> int:
    if not actions:
        return 0

    total = 0
    for action in actions:
        if action.get("action_type") in action_types:
            total += _to_int(action.get("value"))
    return total


def _sum_message_conversation_starts(actions: list[dict[str, Any]] | None) -> int:
    if not actions:
        return 0

    values = [
        _to_int(action.get("value"))
        for action in actions
        if action.get("action_type") in MESSAGE_ACTION_TYPES
    ]
    # Meta can return aliases for the same metric; the report should show the Ads Manager row only.
    return max(values) if values else 0


def _sum_form_leads(actions: list[dict[str, Any]] | None) -> int:
    if not actions:
        return 0

    form_values = [
        _to_int(action.get("value"))
        for action in actions
        if action.get("action_type") in FORM_LEAD_ACTION_TYPES
    ]
    if form_values:
        return max(form_values)

    fallback_values = [
        _to_int(action.get("value"))
        for action in actions
        if action.get("action_type") in FORM_LEAD_FALLBACK_ACTION_TYPES
    ]
    return max(fallback_values) if fallback_values else 0


def _sum_profile_visits(actions: list[dict[str, Any]] | None) -> int:
    if not actions:
        return 0

    values = [
        _to_int(action.get("value"))
        for action in actions
        if action.get("action_type") in PROFILE_VISIT_ACTION_TYPES
    ]
    return max(values) if values else 0


def _sum_followers(actions: list[dict[str, Any]] | None) -> int:
    if not actions:
        return 0

    values = [
        _to_int(action.get("value"))
        for action in actions
        if action.get("action_type") in FOLLOW_ACTION_TYPES
    ]
    return max(values) if values else 0


def _result_events(payload: dict[str, Any]) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    for field in ("actions", "conversions"):
        values = payload.get(field)
        if isinstance(values, list):
            events.extend(item for item in values if isinstance(item, dict))
    return events


def _result_entry_value(entry: dict[str, Any]) -> int:
    values = entry.get("values")
    if isinstance(values, list):
        parsed_values = [
            _to_int(value.get("value") if isinstance(value, dict) else value)
            for value in values
        ]
        return max(parsed_values) if parsed_values else 0

    if isinstance(values, dict):
        return _to_int(values.get("value"))

    return _to_int(entry.get("value"))


def _result_metrics(payload: dict[str, Any]) -> dict[str, int]:
    results = payload.get("results")
    if not isinstance(results, list):
        return {}

    metrics: dict[str, int] = {}
    for metric_key, indicator_tokens in RESULT_METRIC_INDICATORS.items():
        values: list[int] = []
        for result in results:
            if not isinstance(result, dict):
                continue

            indicator = str(result.get("indicator") or result.get("action_type") or "").lower()
            if any(token in indicator for token in indicator_tokens):
                values.append(_result_entry_value(result))

        if values:
            # Meta can return aliases or attribution windows; Ads Manager shows the best matching row.
            metrics[metric_key] = max(values)

    return metrics


def _normalize_message_destination(value: Any) -> str | None:
    if not value:
        return None

    normalized = str(value).lower()
    if "whatsapp" in normalized:
        return "whatsapp"
    if "instagram" in normalized or "ig" in normalized:
        return "instagram"
    if "messenger" in normalized or "message" in normalized:
        return "messenger"
    return None


def _sum_message_destinations_from_actions(
    actions: list[dict[str, Any]] | None,
    *,
    fallback_destination: str | None = None,
) -> dict[str, int]:
    if not actions:
        return {}

    totals: dict[str, int] = {}
    for action in actions:
        if action.get("action_type") not in MESSAGE_ACTION_TYPES:
            continue

        destination = (
            _normalize_message_destination(action.get("action_destination"))
            or _normalize_message_destination(action.get("destination"))
            or _normalize_message_destination(action.get("action_target_id"))
            or fallback_destination
        )
        if not destination:
            continue
        totals[destination] = totals.get(destination, 0) + _to_int(action.get("value"))

    return totals


def _merge_destination_totals(left: dict[str, int] | None, right: dict[str, int] | None) -> dict[str, int]:
    merged = dict(left or {})
    for key, value in (right or {}).items():
        merged[key] = merged.get(key, 0) + _to_int(value)
    return merged


def _detect_message_destinations(
    *,
    destination_type: str | None = None,
    promoted_object: dict[str, Any] | None = None,
    targeting: dict[str, Any] | None = None,
    campaign_name: str | None = None,
    adset_name: str | None = None,
    ad_name: str | None = None,
) -> list[str]:
    values: list[str] = []
    payload = " ".join(
        str(value).lower()
        for value in (
            destination_type,
            campaign_name,
            adset_name,
            ad_name,
            promoted_object,
            targeting,
        )
        if value
    )

    for token, label in (
        ("messenger", "messenger"),
        ("instagram", "instagram"),
        ("ig_", "instagram"),
        ("whatsapp", "whatsapp"),
    ):
        if token in payload and label not in values:
            values.append(label)

    return values


def _classify_objective_from_actions(actions: list[dict[str, Any]] | None) -> str | None:
    if _sum_message_conversation_starts(actions) > 0:
        return "messages"
    if _sum_form_leads(actions) > 0:
        return "leads"
    if _sum_followers(actions) > 0:
        return "community"
    if _sum_profile_visits(actions) > 0:
        return "profile_visits"
    if _sum_action_values(actions, PURCHASE_ACTION_TYPES) > 0:
        return "sales"
    if _sum_action_values(actions, ENGAGEMENT_ACTION_TYPES) > 0:
        return "engagement"
    return None


def _classify_objective_from_result_metrics(metrics: dict[str, int] | None) -> str | None:
    if not metrics:
        return None

    for metric_key, objective_type in (
        ("messages", "messages"),
        ("leads", "leads"),
        ("profile_visits", "profile_visits"),
        ("purchases", "sales"),
        ("engagements", "engagement"),
    ):
        if _to_int(metrics.get(metric_key)) > 0:
            return objective_type

    return None


def classify_objective(
    *,
    objective: str | None = None,
    optimization_goal: str | None = None,
    destination_type: str | None = None,
    promoted_object: dict[str, Any] | None = None,
    campaign_name: str | None = None,
    adset_name: str | None = None,
    ad_name: str | None = None,
    actions: list[dict[str, Any]] | None = None,
    result_metrics: dict[str, int] | None = None,
) -> str:
    result_objective = _classify_objective_from_result_metrics(result_metrics)
    if result_objective:
        return result_objective

    haystack = " ".join(
        value.lower()
        for value in (
            optimization_goal,
            destination_type,
            str(promoted_object or ""),
            objective,
            campaign_name,
            adset_name,
            ad_name,
        )
        if value
    )

    if any(
        token in haystack
        for token in (
            "message",
            "mensaje",
            "messenger",
            "whatsapp",
            "instagram_direct",
            "instagram direct",
            "conversacion",
            "conversation",
        )
    ):
        return "messages"
    if any(token in haystack for token in ("lead", "formulario", "registro")):
        return "leads"
    if any(token in haystack for token in ("community", "comunidad", "seguidores", "followers", "crecimiento")):
        return "community"
    if any(token in haystack for token in ("profile", "perfil", "instagram", "visita")):
        return "profile_visits"
    if any(token in haystack for token in ("purchase", "sale", "venta", "conversion", "compra")):
        return "sales"
    if any(token in haystack for token in ("engagement", "interaccion", "interaction", "reaccion")):
        return "engagement"
    return _classify_objective_from_actions(actions) or "traffic"


def get_objective_config(objective_type: str) -> dict[str, str]:
    return OBJECTIVE_CONFIG.get(objective_type, OBJECTIVE_CONFIG["traffic"])


def apply_objective_to_metrics(metrics: dict[str, Any], objective_type: str) -> dict[str, Any]:
    objective_config = get_objective_config(objective_type)
    result_key = objective_config["metric_key"]
    results = _to_int(metrics.get(result_key))
    return {
        **metrics,
        "results": results,
        "result_label": objective_config["primary_label"],
        "cost_per_result": round(_to_float(metrics.get("spend")) / results, 2) if results > 0 else None,
    }


def _build_account_ref(account: AdAccount) -> str:
    if account.meta_account_ref and account.meta_account_ref.startswith("act_"):
        return account.meta_account_ref
    return f"act_{account.meta_account_id}"


def _has_reportable_delivery(metrics: dict[str, Any]) -> bool:
    return any(
        (
            _to_float(metrics.get("spend")) > 0,
            _to_int(metrics.get("impressions")) > 0,
            _to_int(metrics.get("reach")) > 0,
            _to_int(metrics.get("results")) > 0,
            _to_int(metrics.get("clicks")) > 0,
        )
    )


def _is_running_meta_entity(*details: dict[str, Any] | None) -> bool:
    statuses = [
        str(status).upper()
        for detail in details
        if detail
        for status in (detail.get("effective_status"),)
        if status
    ]
    if not statuses:
        return True
    return all(status == ACTIVE_META_STATUS for status in statuses)


def _should_include_ad_row(
    *,
    metrics: dict[str, Any],
    ad_detail: dict[str, Any] | None,
    adset_detail: dict[str, Any] | None,
    campaign_detail: dict[str, Any] | None,
    include_inactive_with_results: bool = True,
) -> bool:
    if not _has_reportable_delivery(metrics):
        return False

    if include_inactive_with_results and _to_int(metrics.get("results")) > 0:
        return True

    campaign_status = str((campaign_detail or {}).get("effective_status") or "").upper()
    if campaign_status and campaign_status != ACTIVE_META_STATUS:
        return False

    if _is_running_meta_entity(ad_detail, adset_detail):
        return True

    return False


def normalize_insight_metrics(
    payload: dict[str, Any],
    objective_type: str | None = None,
    fallback_message_destination: str | None = None,
) -> dict[str, Any]:
    spend = round(_to_float(payload.get("spend")), 2)
    impressions = _to_int(payload.get("impressions"))
    reach = _to_int(payload.get("reach"))
    actions = payload.get("actions")
    events = _result_events(payload)
    meta_results = _result_metrics(payload)
    link_clicks = _to_int(payload.get("inline_link_clicks")) or _sum_action_values(actions, LINK_CLICK_ACTION_TYPES)
    clicks = link_clicks
    leads = meta_results.get("leads") or _sum_form_leads(events)
    messages = meta_results.get("messages") or _sum_message_conversation_starts(events)
    profile_visits = meta_results.get("profile_visits") or _sum_profile_visits(events)
    purchases = meta_results.get("purchases") or _sum_action_values(actions, PURCHASE_ACTION_TYPES)
    engagements = meta_results.get("engagements") or _sum_action_values(actions, ENGAGEMENT_ACTION_TYPES)
    followers = meta_results.get("followers") or _sum_followers(events)
    reactions = _sum_action_values(actions, REACTION_ACTION_TYPES)
    comments = _sum_action_values(actions, COMMENT_ACTION_TYPES)
    shares = _sum_action_values(actions, SHARE_ACTION_TYPES)
    saves = _sum_action_values(actions, SAVE_ACTION_TYPES)
    video_views = _sum_action_values(actions, VIDEO_VIEW_ACTION_TYPES)
    message_destinations = _sum_message_destinations_from_actions(
        actions,
        fallback_destination=fallback_message_destination,
    )

    ctr = (clicks / impressions) * 100 if impressions > 0 else 0

    cpc = spend / clicks if clicks > 0 else 0

    cpm = _to_float(payload.get("cpm"))
    if cpm == 0 and impressions > 0:
        cpm = (spend / impressions) * 1000

    detected_objective = objective_type or classify_objective(
        objective=payload.get("objective"),
        optimization_goal=payload.get("optimization_goal"),
        destination_type=payload.get("destination_type"),
        promoted_object=payload.get("promoted_object"),
        campaign_name=payload.get("campaign_name"),
        adset_name=payload.get("adset_name"),
        ad_name=payload.get("ad_name"),
        actions=events,
        result_metrics=meta_results,
    )
    metrics = {
        "spend": spend,
        "impressions": impressions,
        "reach": reach,
        "clicks": clicks,
        "link_clicks": link_clicks,
        "ctr": round(ctr, 2),
        "cpc": round(cpc, 2),
        "cpm": round(cpm, 2),
        "leads": leads,
        "messages": messages,
        "profile_visits": profile_visits,
        "purchases": purchases,
        "engagements": engagements,
        "followers": followers,
        "reactions": reactions,
        "comments": comments,
        "shares": shares,
        "saves": saves,
        "video_views": video_views,
        "message_destinations": message_destinations,
        "cost_per_lead": round(spend / leads, 2) if leads > 0 else None,
    }
    return apply_objective_to_metrics(metrics, detected_objective)


def fetch_account_insights(
    *,
    account: AdAccount,
    access_token: str,
    since: date,
    until: date,
) -> tuple[dict[str, Any], dict[str, Any]]:
    account_ref = _build_account_ref(account)
    payload = _request_meta_json(
        _meta_graph_url(f"{account_ref}/insights"),
        params={
            "access_token": access_token,
            "fields": f"account_id,account_name,{INSIGHT_METRIC_FIELDS}",
            "level": "account",
            "time_range": json.dumps(
                {
                    "since": since.isoformat(),
                    "until": until.isoformat(),
                }
            ),
            "limit": 25,
        },
    )

    insight = payload.get("data", [{}])[0] if payload.get("data") else {}
    return normalize_insight_metrics(insight), insight


def fetch_adset_details(
    *,
    adset_ids: set[str],
    access_token: str,
) -> dict[str, dict[str, Any]]:
    details: dict[str, dict[str, Any]] = {}
    for chunk in _chunked(adset_ids):
        payload = _request_meta_json_optional(
            _meta_graph_url("/"),
            params={
                "access_token": access_token,
                "ids": ",".join(chunk),
                "fields": "id,name,campaign_id,optimization_goal,destination_type,promoted_object,effective_status",
            },
        )
        if not payload:
            continue

        details.update(
            {
                adset_id: detail
                for adset_id, detail in payload.items()
                if isinstance(detail, dict)
            }
        )

    return details


def fetch_ad_details(
    *,
    ad_ids: set[str],
    access_token: str,
) -> dict[str, dict[str, Any]]:
    details: dict[str, dict[str, Any]] = {}
    for chunk in _chunked(ad_ids):
        payload = _request_meta_json_optional(
            _meta_graph_url("/"),
            params={
                "access_token": access_token,
                "ids": ",".join(chunk),
                "fields": "id,name,effective_status,configured_status,status,campaign_id,adset_id",
            },
        )
        if not payload:
            continue

        details.update(
            {
                ad_id: detail
                for ad_id, detail in payload.items()
                if isinstance(detail, dict)
            }
        )

    return details


def fetch_campaign_details(
    *,
    campaign_ids: set[str],
    access_token: str,
) -> dict[str, dict[str, Any]]:
    details: dict[str, dict[str, Any]] = {}
    for chunk in _chunked(campaign_ids):
        payload = _request_meta_json_optional(
            _meta_graph_url("/"),
            params={
                "access_token": access_token,
                "ids": ",".join(chunk),
                "fields": "id,name,effective_status,configured_status,status,objective",
            },
        )
        if not payload:
            continue

        details.update(
            {
                campaign_id: detail
                for campaign_id, detail in payload.items()
                if isinstance(detail, dict)
            }
        )

    return details


def fetch_ad_destination_breakdowns(
    *,
    account: AdAccount,
    access_token: str,
    since: date,
    until: date,
) -> dict[str, dict[str, int]]:
    account_ref = _build_account_ref(account)
    params: dict[str, Any] = {
        "access_token": access_token,
        "fields": "ad_id,adset_id,actions",
        "level": "ad",
        "action_breakdowns": "action_destination",
        "time_range": json.dumps(
            {
                "since": since.isoformat(),
                "until": until.isoformat(),
            }
        ),
        "limit": 200,
    }
    breakdowns: dict[str, dict[str, int]] = {}

    for payload in _request_meta_pages(f"{account_ref}/insights", params):
        for row in payload.get("data", []):
            ad_id = row.get("ad_id")
            if not ad_id:
                continue
            destination = _normalize_message_destination(row.get("action_destination"))
            row_totals = _sum_message_destinations_from_actions(
                row.get("actions"),
                fallback_destination=destination,
            )
            breakdowns[ad_id] = _merge_destination_totals(breakdowns.get(ad_id), row_totals)

    return breakdowns


def fetch_campaign_level_insights(
    *,
    account: AdAccount,
    access_token: str,
    since: date,
    until: date,
) -> dict[str, dict[str, Any]]:
    account_ref = _build_account_ref(account)
    params: dict[str, Any] = {
        "access_token": access_token,
        "fields": f"campaign_id,campaign_name,objective,{INSIGHT_METRIC_FIELDS}",
        "level": "campaign",
        "time_range": json.dumps(
            {
                "since": since.isoformat(),
                "until": until.isoformat(),
            }
        ),
        "limit": 200,
    }
    insights: dict[str, dict[str, Any]] = {}

    for payload in _request_meta_pages(f"{account_ref}/insights", params):
        for row in payload.get("data", []):
            campaign_id = row.get("campaign_id")
            if not campaign_id:
                continue

            objective_type = classify_objective(
                objective=row.get("objective"),
                campaign_name=row.get("campaign_name"),
                actions=_result_events(row),
                result_metrics=_result_metrics(row),
            )
            objective_config = get_objective_config(objective_type)
            insights[str(campaign_id)] = {
                "objective_type": objective_type,
                "objective_label": objective_config["label"],
                "metrics": normalize_insight_metrics(row, objective_type=objective_type),
                "raw_insight": row,
            }

    return insights


def fetch_adset_level_insights(
    *,
    account: AdAccount,
    access_token: str,
    since: date,
    until: date,
    adset_details: dict[str, dict[str, Any]],
) -> dict[str, dict[str, Any]]:
    account_ref = _build_account_ref(account)
    params: dict[str, Any] = {
        "access_token": access_token,
        "fields": f"campaign_id,campaign_name,adset_id,adset_name,objective,{INSIGHT_METRIC_FIELDS}",
        "level": "adset",
        "time_range": json.dumps(
            {
                "since": since.isoformat(),
                "until": until.isoformat(),
            }
        ),
        "limit": 200,
    }
    insights: dict[str, dict[str, Any]] = {}

    for payload in _request_meta_pages(f"{account_ref}/insights", params):
        for row in payload.get("data", []):
            adset_id = str(row.get("adset_id") or "")
            if not adset_id:
                continue

            adset = adset_details.get(adset_id, {})
            detected_destinations = _detect_message_destinations(
                destination_type=adset.get("destination_type"),
                promoted_object=adset.get("promoted_object"),
                targeting=adset.get("targeting"),
                campaign_name=row.get("campaign_name"),
                adset_name=row.get("adset_name") or adset.get("name"),
            )
            fallback_destination = detected_destinations[0] if len(detected_destinations) == 1 else None
            objective_type = classify_objective(
                objective=row.get("objective"),
                optimization_goal=adset.get("optimization_goal"),
                destination_type=adset.get("destination_type"),
                promoted_object=adset.get("promoted_object"),
                campaign_name=row.get("campaign_name"),
                adset_name=row.get("adset_name") or adset.get("name"),
                actions=_result_events(row),
                result_metrics=_result_metrics(row),
            )
            objective_config = get_objective_config(objective_type)
            insights[adset_id] = {
                "objective_type": objective_type,
                "objective_label": objective_config["label"],
                "message_destinations": detected_destinations,
                "metrics": normalize_insight_metrics(
                    row,
                    objective_type=objective_type,
                    fallback_message_destination=fallback_destination,
                ),
                "raw_insight": row,
            }

    return insights


def fetch_ad_level_insights(
    *,
    account: AdAccount,
    access_token: str,
    since: date,
    until: date,
    include_inactive_with_results: bool = True,
) -> list[dict[str, Any]]:
    account_ref = _build_account_ref(account)
    rows: list[dict[str, Any]] = []
    params: dict[str, Any] = {
        "access_token": access_token,
        "fields": (
            f"campaign_id,campaign_name,adset_id,adset_name,ad_id,ad_name,objective,{INSIGHT_METRIC_FIELDS}"
        ),
        "level": "ad",
        "time_range": json.dumps(
            {
                "since": since.isoformat(),
                "until": until.isoformat(),
            }
        ),
        "limit": 200,
    }

    for payload in _request_meta_pages(f"{account_ref}/insights", params):
        rows.extend(payload.get("data", []))

    adset_details = fetch_adset_details(
        adset_ids={str(row.get("adset_id")) for row in rows if row.get("adset_id")},
        access_token=access_token,
    )
    ad_details = fetch_ad_details(
        ad_ids={str(row.get("ad_id")) for row in rows if row.get("ad_id")},
        access_token=access_token,
    )
    campaign_details = fetch_campaign_details(
        campaign_ids={str(row.get("campaign_id")) for row in rows if row.get("campaign_id")},
        access_token=access_token,
    )
    try:
        destination_breakdowns = fetch_ad_destination_breakdowns(
            account=account,
            access_token=access_token,
            since=since,
            until=until,
        )
    except MetaServiceError:
        destination_breakdowns = {}

    normalized_rows: list[dict[str, Any]] = []
    for row in rows:
        adset_id = str(row.get("adset_id") or "")
        ad_id = str(row.get("ad_id") or "")
        campaign_id = str(row.get("campaign_id") or "")
        adset = adset_details.get(adset_id, {})
        ad_detail = ad_details.get(ad_id, {})
        campaign_detail = campaign_details.get(campaign_id, {})
        detected_destinations = _detect_message_destinations(
            destination_type=adset.get("destination_type"),
            promoted_object=adset.get("promoted_object"),
            targeting=adset.get("targeting"),
            campaign_name=row.get("campaign_name"),
            adset_name=row.get("adset_name") or adset.get("name"),
            ad_name=row.get("ad_name"),
        )
        fallback_destination = detected_destinations[0] if len(detected_destinations) == 1 else None
        objective_type = classify_objective(
            objective=row.get("objective"),
            optimization_goal=adset.get("optimization_goal"),
            destination_type=adset.get("destination_type"),
            promoted_object=adset.get("promoted_object"),
            campaign_name=row.get("campaign_name"),
            adset_name=row.get("adset_name") or adset.get("name"),
            ad_name=row.get("ad_name"),
            actions=_result_events(row),
            result_metrics=_result_metrics(row),
        )
        objective_config = get_objective_config(objective_type)
        metrics = normalize_insight_metrics(
            row,
            objective_type=objective_type,
            fallback_message_destination=fallback_destination,
        )
        if not _should_include_ad_row(
            metrics=metrics,
            ad_detail=ad_detail,
            adset_detail=adset,
            campaign_detail=campaign_detail,
            include_inactive_with_results=include_inactive_with_results,
        ):
            continue

        if row.get("ad_id") in destination_breakdowns:
            metrics["message_destinations"] = _merge_destination_totals(
                metrics.get("message_destinations"),
                destination_breakdowns[row["ad_id"]],
            )
        normalized_rows.append(
            {
                "campaign_id": row.get("campaign_id"),
                "campaign_name": row.get("campaign_name") or "Campana sin nombre",
                "adset_id": adset_id or None,
                "adset_name": row.get("adset_name") or adset.get("name") or "Conjunto sin nombre",
                "ad_id": row.get("ad_id"),
                "ad_name": row.get("ad_name") or "Anuncio sin nombre",
                "objective_type": objective_type,
                "objective_label": objective_config["label"],
                "campaign_objective_label": row.get("objective"),
                "optimization_goal": adset.get("optimization_goal"),
                "destination_type": adset.get("destination_type"),
                "message_destinations": detected_destinations,
                "adset_raw": adset,
                "ad_raw": ad_detail,
                "campaign_raw": campaign_detail,
                "primary_metric_label": objective_config["primary_label"],
                "primary_metric_value": _to_int(metrics.get("results")),
                "thumbnail_url": None,
                "metrics": metrics,
                "raw_insight": row,
            }
        )

    top_rows = sorted(normalized_rows, key=lambda item: _to_float(item["metrics"].get("spend")), reverse=True)[:24]
    thumbnail_by_ad_id = {
        row["ad_id"]: fetch_ad_asset_image(
            ad_id=row["ad_id"],
            access_token=access_token,
            account_ref=account_ref,
        )
        for row in top_rows
        if row.get("ad_id")
    }
    for row in normalized_rows:
        row["thumbnail_url"] = thumbnail_by_ad_id.get(row.get("ad_id"))

    return sorted(normalized_rows, key=lambda item: _to_float(item["metrics"].get("spend")), reverse=True)


def _append_candidate(candidates: list[str], value: Any) -> None:
    if isinstance(value, str) and value.startswith(("http://", "https://")):
        candidates.append(value)


def _extract_creative_image_candidates(creative: dict[str, Any]) -> list[str]:
    candidates: list[str] = []
    _append_candidate(candidates, creative.get("image_url"))

    object_story_spec = creative.get("object_story_spec") or {}
    for story_key in ("link_data", "photo_data", "video_data"):
        story_data = object_story_spec.get(story_key) or {}
        _append_candidate(candidates, story_data.get("image_url"))
        _append_candidate(candidates, story_data.get("picture"))
        _append_candidate(candidates, story_data.get("url"))

        for attachment in story_data.get("child_attachments") or []:
            _append_candidate(candidates, attachment.get("image_url"))
            _append_candidate(candidates, attachment.get("picture"))

    asset_feed_spec = creative.get("asset_feed_spec") or {}
    for image in asset_feed_spec.get("images") or []:
        _append_candidate(candidates, image.get("url"))
        _append_candidate(candidates, image.get("image_url"))
        _append_candidate(candidates, image.get("thumbnail_url"))

    return candidates


def _fetch_ad_image_by_hash(*, account_ref: str, image_hash: str, access_token: str) -> str | None:
    payload = _request_meta_json_optional(
        _meta_graph_url(f"{account_ref}/adimages"),
        params={
            "access_token": access_token,
            "fields": "hash,url,permalink_url",
            "hashes": json.dumps([image_hash]),
        },
    )
    if not payload:
        return None

    image = (payload.get("data") or [{}])[0]
    return image.get("url") or image.get("permalink_url")


def _extract_story_image(payload: dict[str, Any]) -> str | None:
    candidates: list[str] = []
    _append_candidate(candidates, payload.get("full_picture"))
    _append_candidate(candidates, payload.get("picture"))

    attachments = payload.get("attachments", {}).get("data", [])
    for attachment in attachments:
        media = attachment.get("media") or {}
        image = media.get("image") or {}
        _append_candidate(candidates, image.get("src"))

        for subattachment in attachment.get("subattachments", {}).get("data", []):
            submedia = subattachment.get("media") or {}
            subimage = submedia.get("image") or {}
            _append_candidate(candidates, subimage.get("src"))

    return candidates[0] if candidates else None


def _fetch_story_image(*, story_id: str, access_token: str) -> str | None:
    payload = _request_meta_json_optional(
        _meta_graph_url(story_id),
        params={
            "access_token": access_token,
            "fields": "full_picture,picture,attachments{media,subattachments}",
        },
    )
    if not payload:
        return None
    return _extract_story_image(payload)


def fetch_ad_asset_image(*, ad_id: str, access_token: str, account_ref: str) -> str | None:
    if not ad_id:
        return None

    payload = _request_meta_json_optional(
        _meta_graph_url(ad_id),
        params={
            "access_token": access_token,
            "fields": (
                "creative{image_url,thumbnail_url,image_hash,object_story_id,"
                "effective_object_story_id,object_story_spec,asset_feed_spec}"
            ),
            "thumbnail_width": 1080,
            "thumbnail_height": 1080,
        },
    )
    if not payload:
        payload = _request_meta_json_optional(
            _meta_graph_url(ad_id),
            params={
                "access_token": access_token,
                "fields": "creative{image_url,thumbnail_url}",
                "thumbnail_width": 1080,
                "thumbnail_height": 1080,
            },
        )
    if not payload:
        return None

    creative = payload.get("creative") or {}
    for candidate in _extract_creative_image_candidates(creative):
        return candidate

    image_hash = creative.get("image_hash")
    if image_hash:
        image_url = _fetch_ad_image_by_hash(
            account_ref=account_ref,
            image_hash=image_hash,
            access_token=access_token,
        )
        if image_url:
            return image_url

    story_id = creative.get("effective_object_story_id") or creative.get("object_story_id")
    if story_id:
        story_image = _fetch_story_image(story_id=story_id, access_token=access_token)
        if story_image:
            return story_image

    return creative.get("thumbnail_url")


def add_metrics(left: dict[str, Any], right: dict[str, Any], objective_type: str | None = None) -> dict[str, Any]:
    spend = round(_to_float(left.get("spend")) + _to_float(right.get("spend")), 2)
    impressions = _to_int(left.get("impressions")) + _to_int(right.get("impressions"))
    reach = _to_int(left.get("reach")) + _to_int(right.get("reach"))
    clicks = _to_int(left.get("clicks")) + _to_int(right.get("clicks"))
    link_clicks = _to_int(left.get("link_clicks")) + _to_int(right.get("link_clicks"))
    leads = _to_int(left.get("leads")) + _to_int(right.get("leads"))
    messages = _to_int(left.get("messages")) + _to_int(right.get("messages"))
    profile_visits = _to_int(left.get("profile_visits")) + _to_int(right.get("profile_visits"))
    purchases = _to_int(left.get("purchases")) + _to_int(right.get("purchases"))
    engagements = _to_int(left.get("engagements")) + _to_int(right.get("engagements"))
    followers = _to_int(left.get("followers")) + _to_int(right.get("followers"))
    reactions = _to_int(left.get("reactions")) + _to_int(right.get("reactions"))
    comments = _to_int(left.get("comments")) + _to_int(right.get("comments"))
    shares = _to_int(left.get("shares")) + _to_int(right.get("shares"))
    saves = _to_int(left.get("saves")) + _to_int(right.get("saves"))
    video_views = _to_int(left.get("video_views")) + _to_int(right.get("video_views"))
    message_destinations = _merge_destination_totals(
        left.get("message_destinations"),
        right.get("message_destinations"),
    )
    metrics = {
        "spend": spend,
        "impressions": impressions,
        "reach": reach,
        "clicks": clicks,
        "link_clicks": link_clicks,
        "ctr": round((clicks / impressions) * 100, 2) if impressions > 0 else 0,
        "cpc": round(spend / clicks, 2) if clicks > 0 else 0,
        "cpm": round((spend / impressions) * 1000, 2) if impressions > 0 else 0,
        "leads": leads,
        "messages": messages,
        "profile_visits": profile_visits,
        "purchases": purchases,
        "engagements": engagements,
        "followers": followers,
        "reactions": reactions,
        "comments": comments,
        "shares": shares,
        "saves": saves,
        "video_views": video_views,
        "message_destinations": message_destinations,
        "cost_per_lead": round(spend / leads, 2) if leads > 0 else None,
    }
    if objective_type:
        return apply_objective_to_metrics(metrics, objective_type)

    result_label = str(right.get("result_label") or left.get("result_label") or "Clics en enlace")
    objective_by_label = {
        "Mensajes": "messages",
        "Conversaciones iniciadas": "messages",
        "Visitas al perfil de Instagram": "community",
        "Clientes potenciales (formulario)": "leads",
        "Leads": "leads",
        "Visitas al perfil": "profile_visits",
        "Compras": "sales",
        "Interacciones": "engagement",
        "Clics en enlace": "traffic",
        "Clics": "traffic",
    }
    return apply_objective_to_metrics(metrics, objective_by_label.get(result_label, "traffic"))
