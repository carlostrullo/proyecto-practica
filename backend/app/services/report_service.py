from __future__ import annotations

from collections import Counter
from datetime import date
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.ad_account import AdAccount
from app.models.client import Client
from app.models.metric_snapshot import MetricSnapshot
from app.models.report import Report
from app.schemas.report import (
    ManualReportBulkGenerateRequest,
    ManualReportBulkItem,
    ManualReportBulkResponse,
    ManualReportGenerateRequest,
    ManualReportPreview,
    ReportAccountBreakdown,
    ReportAdBreakdown,
    ReportCampaignSection,
    ReportMetrics,
    ReportRead,
)
from app.services.insight_service import (
    add_metrics,
    apply_objective_to_metrics,
    fetch_account_insights,
    fetch_ad_level_insights,
    get_objective_config,
)
from app.services.meta_service import MetaServiceError


class ReportServiceError(Exception):
    pass


class MetaReconnectRequired(ReportServiceError):
    pass


EMPTY_METRICS = {
    "spend": 0,
    "impressions": 0,
    "reach": 0,
    "clicks": 0,
    "link_clicks": 0,
    "ctr": 0,
    "cpc": 0,
    "cpm": 0,
    "leads": 0,
    "messages": 0,
    "profile_visits": 0,
    "purchases": 0,
    "engagements": 0,
    "followers": 0,
    "reactions": 0,
    "comments": 0,
    "shares": 0,
    "saves": 0,
    "video_views": 0,
    "message_destinations": {},
    "results": 0,
    "result_label": "Clics en enlace",
    "cost_per_result": None,
    "cost_per_lead": None,
}


def is_meta_reconnect_error(message: str) -> bool:
    normalized = message.lower()
    return any(
        token in normalized
        for token in (
            "access token",
            "validating access token",
            "session has expired",
            "invalid oauth",
            "could not be decrypted",
            "malformed access token",
            "oauth",
        )
    )


def _get_client_with_meta(db: Session, client_id: int) -> Client:
    statement = (
        select(Client)
        .options(
            selectinload(Client.ad_accounts),
            selectinload(Client.meta_connections),
        )
        .where(Client.id == client_id)
    )
    client = db.scalars(statement).first()
    if client is None:
        raise ReportServiceError("El cliente no existe.")
    return client


def _get_active_connection(client: Client):
    if not client.meta_connections:
        return None
    return sorted(client.meta_connections, key=lambda item: (item.updated_at, item.id), reverse=True)[0]


def _resolve_accounts(client: Client, account_ids: list[int] | None) -> list[AdAccount]:
    if account_ids:
        selected_ids = set(account_ids)
        accounts = [account for account in client.ad_accounts if account.id in selected_ids]
    else:
        accounts = [account for account in client.ad_accounts if account.is_selected]

    return sorted(accounts, key=lambda item: item.name.lower())


def _pick_currency(accounts: list[AdAccount]) -> str | None:
    values = [account.currency for account in accounts if account.currency]
    if not values:
        return None
    return Counter(values).most_common(1)[0][0]


def _empty_metrics_for_objective(objective_type: str) -> dict[str, Any]:
    return apply_objective_to_metrics({**EMPTY_METRICS, "message_destinations": {}}, objective_type)


def _sum_section_metrics(sections: list[ReportCampaignSection], objective_type: str) -> dict[str, Any]:
    totals = _empty_metrics_for_objective(objective_type)
    for section in sections:
        totals = add_metrics(totals, section.metrics.model_dump(), objective_type=objective_type)
    return apply_objective_to_metrics(totals, objective_type)


def _dominant_campaign_objective(sections: list[ReportCampaignSection]) -> str:
    if not sections:
        return "traffic"
    top_section = max(sections, key=lambda item: item.metrics.spend)
    return top_section.objective_type


def _objective_from_result_label(label: str | None) -> str:
    return {
        "Mensajes": "messages",
        "Conversaciones iniciadas": "messages",
        "Conversaciones": "messages",
        "Visitas al perfil de Instagram": "community",
        "Clientes potenciales (formulario)": "leads",
        "Leads": "leads",
        "Visitas al perfil": "profile_visits",
        "Compras": "sales",
        "Interacciones": "engagement",
        "Clics en enlace": "traffic",
        "Clics": "traffic",
    }.get(label or "", "traffic")


def _dominant_report_objective(
    *,
    sections: list[ReportCampaignSection],
    metrics: dict[str, Any],
) -> str:
    if sections:
        return _dominant_campaign_objective(sections)
    return _objective_from_result_label(str(metrics.get("result_label") or ""))


def _delete_existing_reports_for_accounts(
    db: Session,
    *,
    client_id: int,
    ad_account_ids: list[int],
    report_type: str,
) -> None:
    if not ad_account_ids:
        return

    statement = (
        select(Report)
        .join(Report.snapshots)
        .where(
            Report.client_id == client_id,
            Report.report_type == report_type,
            MetricSnapshot.ad_account_id.in_(set(ad_account_ids)),
        )
    )
    reports = {report.id: report for report in db.scalars(statement).all()}
    for report in reports.values():
        db.delete(report)
    db.flush()


def _report_to_preview(report: Report) -> ManualReportPreview:
    raw_payload = report.raw_payload or {}
    sections = [
        ReportCampaignSection(**section)
        for section in raw_payload.get("campaign_sections", [])
        if isinstance(section, dict)
    ]
    breakdown: list[ReportAccountBreakdown] = []

    for snapshot in sorted(report.snapshots, key=lambda item: (item.ad_account.name if item.ad_account else "", item.id)):
        raw_snapshot = snapshot.raw_payload or {}
        account = snapshot.ad_account
        ad_account_id = snapshot.ad_account_id or raw_snapshot.get("ad_account_id")
        if ad_account_id is None:
            continue

        breakdown.append(
            ReportAccountBreakdown(
                ad_account_id=int(ad_account_id),
                meta_account_id=account.meta_account_id if account else str(raw_snapshot.get("meta_account_id") or ""),
                name=account.name if account else f"Cuenta {raw_snapshot.get('meta_account_id') or ad_account_id}",
                currency=account.currency if account else report.currency,
                metrics=ReportMetrics(**(snapshot.metrics or EMPTY_METRICS)),
                error=raw_snapshot.get("error"),
            )
        )

    objective_type = _dominant_report_objective(sections=sections, metrics=report.metrics or EMPTY_METRICS)
    warnings = [f"{item.name}: {item.error}" for item in breakdown if item.error]
    return ManualReportPreview(
        id=report.id,
        client_id=report.client_id,
        client_name=breakdown[0].name if report.accounts_count == 1 and breakdown else report.client.name,
        report_type=report.report_type,
        status=report.status,
        period_start=report.period_start,
        period_end=report.period_end,
        currency=report.currency,
        accounts_count=report.accounts_count,
        generated_at=report.created_at,
        metrics=ReportMetrics(**(report.metrics or EMPTY_METRICS)),
        objective_label=get_objective_config(objective_type)["label"],
        insights=report.insights,
        recommendations=report.recommendations,
        account_breakdown=breakdown,
        campaign_sections=sections,
        warnings=warnings,
    )


def get_manual_meta_report(db: Session, *, report_id: int) -> ManualReportPreview:
    statement = (
        select(Report)
        .options(
            selectinload(Report.client),
            selectinload(Report.snapshots).selectinload(MetricSnapshot.ad_account),
        )
        .where(Report.id == report_id)
    )
    report = db.scalars(statement).first()
    if report is None:
        raise ReportServiceError("El reporte no existe.")
    return _report_to_preview(report)


def list_stored_manual_meta_reports(
    db: Session,
    *,
    client_id: int,
    since: date,
    until: date,
    account_ids: list[int] | None,
) -> ManualReportBulkResponse:
    client = _get_client_with_meta(db, client_id)
    accounts = _resolve_accounts(client, account_ids)
    if not accounts:
        return ManualReportBulkResponse(
            client_id=client.id,
            client_name=client.name,
            generated_count=0,
            failed_count=0,
            results=[],
        )

    account_id_set = {account.id for account in accounts}
    statement = (
        select(MetricSnapshot)
        .join(MetricSnapshot.report)
        .options(
            selectinload(MetricSnapshot.ad_account),
            selectinload(MetricSnapshot.report).selectinload(Report.client),
            selectinload(MetricSnapshot.report)
            .selectinload(Report.snapshots)
            .selectinload(MetricSnapshot.ad_account),
        )
        .where(
            MetricSnapshot.client_id == client.id,
            MetricSnapshot.ad_account_id.in_(account_id_set),
        )
        .order_by(Report.created_at.desc(), Report.id.desc())
    )

    report_by_account_id: dict[int, Report] = {}
    for snapshot in db.scalars(statement).all():
        if snapshot.ad_account_id is None or snapshot.ad_account_id in report_by_account_id:
            continue
        report_by_account_id[snapshot.ad_account_id] = snapshot.report

    results: list[ManualReportBulkItem] = []
    for account in accounts:
        report = report_by_account_id.get(account.id)
        results.append(
            ManualReportBulkItem(
                ad_account_id=account.id,
                meta_account_id=account.meta_account_id,
                account_name=account.name,
                currency=account.currency,
                report=_report_to_preview(report) if report else None,
            )
        )

    generated_count = sum(1 for item in results if item.report is not None)
    return ManualReportBulkResponse(
        client_id=client.id,
        client_name=client.name,
        generated_count=generated_count,
        failed_count=len(results) - generated_count,
        results=results,
    )


def _build_campaign_sections(
    *,
    ad_rows: list[dict[str, Any]],
    currency: str | None,
) -> list[ReportCampaignSection]:
    grouped: dict[str, dict[str, Any]] = {}

    for row in ad_rows:
        section_key = row.get("adset_id") or row.get("adset_name") or row.get("campaign_id") or "adset-unknown"
        if section_key not in grouped:
            grouped[section_key] = {
                "campaign_id": row.get("campaign_id"),
                "campaign_name": row.get("campaign_name") or "Campana sin nombre",
                "adset_id": row.get("adset_id"),
                "adset_name": row.get("adset_name") or "Conjunto sin nombre",
                "campaign_objective_label": row.get("campaign_objective_label"),
                "optimization_goal": row.get("optimization_goal"),
                "destination_type": row.get("destination_type"),
                "message_destinations": row.get("message_destinations") or [],
                "adset_raw": row.get("adset_raw") or {},
                "ads": [],
            }
        grouped[section_key]["ads"].append(row)

    sections: list[ReportCampaignSection] = []
    for group in grouped.values():
        ads = sorted(
            group["ads"],
            key=lambda item: float(item.get("metrics", {}).get("spend") or 0),
            reverse=True,
        )
        dominant_ad = ads[0] if ads else {}
        objective_type = dominant_ad.get("objective_type") or "traffic"
        objective_config = get_objective_config(objective_type)
        totals = _empty_metrics_for_objective(objective_type)
        ad_breakdown: list[ReportAdBreakdown] = []
        section_destinations = set(group.get("message_destinations") or [])

        for ad in ads:
            metrics = apply_objective_to_metrics(
                ad.get("metrics", {**EMPTY_METRICS, "message_destinations": {}}),
                ad.get("objective_type") or objective_type,
            )
            totals = add_metrics(totals, metrics, objective_type=objective_type)
            section_destinations.update(ad.get("message_destinations") or [])
            ad_breakdown.append(
                ReportAdBreakdown(
                    ad_id=ad.get("ad_id"),
                    ad_name=ad.get("ad_name") or "Anuncio sin nombre",
                    adset_id=ad.get("adset_id"),
                    adset_name=ad.get("adset_name"),
                    campaign_id=ad.get("campaign_id"),
                    campaign_name=ad.get("campaign_name") or group["campaign_name"],
                    objective_type=ad.get("objective_type") or objective_type,
                    objective_label=ad.get("objective_label") or objective_config["label"],
                    optimization_goal=ad.get("optimization_goal"),
                    destination_type=ad.get("destination_type"),
                    message_destinations=ad.get("message_destinations") or [],
                    primary_metric_label=ad.get("primary_metric_label") or objective_config["primary_label"],
                    primary_metric_value=int(metrics.get("results") or 0),
                    thumbnail_url=ad.get("thumbnail_url"),
                    metrics=ReportMetrics(**metrics),
                )
            )

        totals = apply_objective_to_metrics(totals, objective_type)
        sections.append(
            ReportCampaignSection(
                campaign_id=group["campaign_id"],
                campaign_name=group["campaign_name"],
                adset_id=group["adset_id"],
                adset_name=group["adset_name"],
                objective_type=objective_type,
                objective_label=objective_config["label"],
                campaign_objective_label=group.get("campaign_objective_label"),
                optimization_goal=group.get("optimization_goal"),
                destination_type=group.get("destination_type"),
                message_destinations=sorted(section_destinations),
                adset_raw=group.get("adset_raw") or {},
                primary_metric_label=objective_config["primary_label"],
                primary_metric_value=int(totals.get("results") or 0),
                currency=currency,
                metrics=ReportMetrics(**totals),
                ads=ad_breakdown,
            )
        )

    return sorted(sections, key=lambda item: item.metrics.spend, reverse=True)


def _build_insights(
    *,
    report_subject: str,
    metrics: dict[str, Any],
    objective_type: str,
    breakdown: list[ReportAccountBreakdown],
    warnings: list[str],
) -> tuple[list[str], list[str]]:
    objective_config = get_objective_config(objective_type)
    result_label = str(metrics.get("result_label") or objective_config["primary_label"])
    results = int(metrics.get("results") or 0)
    insights = [
        (
            f"{report_subject} registro {metrics['impressions']:,} impresiones, "
            f"{metrics['clicks']:,} clics en enlace y {results:,} {result_label.lower()} en el periodo."
        ),
    ]
    recommendations = []

    if metrics["spend"] > 0:
        insights.append(
            f"La inversion total fue {metrics['spend']:,.2f}; "
            f"el CPC de enlace promedio quedo en {metrics['cpc']:,.2f} y el CPM en {metrics['cpm']:,.2f}."
        )

    if results > 0 and metrics.get("cost_per_result") is not None:
        insights.append(f"El costo por {result_label.lower()} fue {metrics['cost_per_result']:,.2f}.")
        if objective_type == "messages":
            recommendations.append("Priorizar anuncios con mas conversaciones iniciadas y revisar la calidad del primer mensaje.")
        elif objective_type == "community":
            recommendations.append("Reforzar piezas que generen visitas al perfil y convertir ese trafico en seguidores o mensajes.")
        elif objective_type == "profile_visits":
            recommendations.append("Mantener piezas que lleven trafico calificado al perfil y reforzar el CTA hacia contacto.")
        elif objective_type == "leads":
            recommendations.append("Priorizar conjuntos con menor costo por lead antes de escalar presupuesto.")
        else:
            recommendations.append("Escalar gradualmente las piezas con mejor costo por resultado y mantener control de frecuencia.")
    else:
        recommendations.append(
            f"Revisar la medicion del objetivo {objective_config['label'].lower()}: no se detectaron resultados en el periodo."
        )

    if metrics["ctr"] >= 1.5:
        recommendations.append("Mantener las piezas con mejor CTR de enlace y usarlas como referencia creativa del siguiente ciclo.")
    else:
        recommendations.append("Probar variaciones de gancho visual y CTA para elevar el CTR de enlace del siguiente reporte.")

    successful_accounts = [item for item in breakdown if item.error is None]
    if successful_accounts:
        top_account = max(successful_accounts, key=lambda item: item.metrics.spend)
        if len(successful_accounts) == 1:
            insights.append(f"El reporte corresponde a la cuenta {top_account.name}.")
        else:
            insights.append(
                f"La cuenta con mayor inversion fue {top_account.name}, "
                f"con {top_account.metrics.spend:,.2f} del total."
            )

    if warnings:
        recommendations.append("Validar las cuentas con advertencia antes de enviar el informe final al cliente.")

    return insights, recommendations


def generate_manual_meta_report(
    db: Session,
    *,
    payload: ManualReportGenerateRequest,
    requested_by: dict[str, Any],
) -> ManualReportPreview:
    if payload.since > payload.until:
        raise ReportServiceError("La fecha inicial no puede ser posterior a la fecha final.")

    client = _get_client_with_meta(db, payload.client_id)
    connection = _get_active_connection(client)
    if connection is None or not connection.access_token:
        raise ReportServiceError("El cliente no tiene una conexion Meta activa.")

    accounts = _resolve_accounts(client, payload.account_ids)
    if not accounts:
        raise ReportServiceError("Selecciona al menos una cuenta publicitaria para generar el reporte.")

    totals = EMPTY_METRICS.copy()
    raw_payload: dict[str, Any] = {"accounts": [], "notes": payload.notes}
    breakdown: list[ReportAccountBreakdown] = []
    campaign_sections: list[ReportCampaignSection] = []
    warnings: list[str] = []
    successful_accounts = 0

    for account in accounts:
        try:
            metrics, raw_insight = fetch_account_insights(
                account=account,
                access_token=connection.access_token,
                since=payload.since,
                until=payload.until,
            )
            ad_rows = fetch_ad_level_insights(
                account=account,
                access_token=connection.access_token,
                since=payload.since,
                until=payload.until,
                include_inactive_with_results=payload.include_inactive_with_results,
            )
            account_sections = _build_campaign_sections(ad_rows=ad_rows, currency=account.currency)
            if account_sections:
                metrics = _sum_section_metrics(account_sections, _dominant_campaign_objective(account_sections))
            totals = add_metrics(totals, metrics)
            error = None
            successful_accounts += 1
            campaign_sections.extend(account_sections)
        except MetaServiceError as exc:
            if is_meta_reconnect_error(str(exc)):
                raise MetaReconnectRequired(
                    "La sesion de la plataforma debe renovarse para consultar reportes. Inicia sesion nuevamente en Altinea Reporting."
                ) from exc

            metrics = EMPTY_METRICS.copy()
            raw_insight = {"error": str(exc)}
            ad_rows = []
            account_sections = []
            error = str(exc)
            warnings.append(f"{account.name}: {exc}")

        raw_payload["accounts"].append(
            {
                "ad_account_id": account.id,
                "meta_account_id": account.meta_account_id,
                "raw_insight": raw_insight,
                "ad_level_count": len(ad_rows),
                "campaign_sections": [section.model_dump() for section in account_sections],
                "error": error,
            }
        )
        breakdown.append(
            ReportAccountBreakdown(
                ad_account_id=account.id,
                meta_account_id=account.meta_account_id,
                name=account.name,
                currency=account.currency,
                metrics=ReportMetrics(**metrics),
                error=error,
            )
        )

    if successful_accounts == 0:
        raise ReportServiceError("Meta no devolvio metricas para las cuentas seleccionadas.")

    report_objective_type = _dominant_report_objective(sections=campaign_sections, metrics=totals)
    totals = apply_objective_to_metrics(totals, report_objective_type)
    objective_label = get_objective_config(report_objective_type)["label"]
    insights, recommendations = _build_insights(
        report_subject=accounts[0].name if len(accounts) == 1 else client.name,
        metrics=totals,
        objective_type=report_objective_type,
        breakdown=breakdown,
        warnings=warnings,
    )
    currency = _pick_currency(accounts)

    _delete_existing_reports_for_accounts(
        db,
        client_id=client.id,
        ad_account_ids=[account.id for account in accounts],
        report_type=payload.report_type,
    )

    report = Report(
        client_id=client.id,
        report_type=payload.report_type,
        status="generated_with_warnings" if warnings else "generated",
        period_start=payload.since,
        period_end=payload.until,
        currency=currency,
        accounts_count=len(accounts),
        metrics=totals,
        insights=insights,
        recommendations=recommendations,
        raw_payload={**raw_payload, "campaign_sections": [section.model_dump() for section in campaign_sections]},
        requested_by_sub=requested_by.get("sub"),
        requested_by_email=requested_by.get("email"),
    )
    db.add(report)
    db.flush()

    for item in breakdown:
        db.add(
            MetricSnapshot(
                report_id=report.id,
                client_id=client.id,
                ad_account_id=item.ad_account_id,
                source="meta_ads",
                period_start=payload.since,
                period_end=payload.until,
                metrics=item.metrics.model_dump(),
                raw_payload=next(
                    raw_account
                    for raw_account in raw_payload["accounts"]
                    if raw_account["ad_account_id"] == item.ad_account_id
                ),
            )
        )

    db.commit()
    db.refresh(report)

    return ManualReportPreview(
        id=report.id,
        client_id=client.id,
        client_name=accounts[0].name if len(accounts) == 1 else client.name,
        report_type=report.report_type,
        status=report.status,
        period_start=report.period_start,
        period_end=report.period_end,
        currency=report.currency,
        accounts_count=report.accounts_count,
        generated_at=report.created_at,
        metrics=ReportMetrics(**report.metrics),
        objective_label=objective_label,
        insights=report.insights,
        recommendations=report.recommendations,
        account_breakdown=breakdown,
        campaign_sections=campaign_sections,
        warnings=warnings,
    )


def generate_bulk_manual_meta_reports(
    db: Session,
    *,
    payload: ManualReportBulkGenerateRequest,
    requested_by: dict[str, Any],
) -> ManualReportBulkResponse:
    client = _get_client_with_meta(db, payload.client_id)
    accounts = _resolve_accounts(client, payload.account_ids)
    if not accounts:
        raise ReportServiceError("Selecciona al menos una cuenta publicitaria para generar reportes.")

    results: list[ManualReportBulkItem] = []
    needs_reconnect = False

    for account in accounts:
        single_payload = ManualReportGenerateRequest(
            client_id=payload.client_id,
            since=payload.since,
                until=payload.until,
                account_ids=[account.id],
                include_inactive_with_results=payload.include_inactive_with_results,
                report_type=payload.report_type,
                notes=payload.notes,
            )

        try:
            report = generate_manual_meta_report(db, payload=single_payload, requested_by=requested_by)
            results.append(
                ManualReportBulkItem(
                    ad_account_id=account.id,
                    meta_account_id=account.meta_account_id,
                    account_name=account.name,
                    currency=account.currency,
                    report=report,
                )
            )
        except MetaReconnectRequired as exc:
            needs_reconnect = True
            results.append(
                ManualReportBulkItem(
                    ad_account_id=account.id,
                    meta_account_id=account.meta_account_id,
                    account_name=account.name,
                    currency=account.currency,
                    error=str(exc),
                    needs_reconnect=True,
                )
            )
            break
        except ReportServiceError as exc:
            results.append(
                ManualReportBulkItem(
                    ad_account_id=account.id,
                    meta_account_id=account.meta_account_id,
                    account_name=account.name,
                    currency=account.currency,
                    error=str(exc),
                    needs_reconnect=is_meta_reconnect_error(str(exc)),
                )
            )

    generated_count = sum(1 for item in results if item.report is not None)
    failed_count = sum(1 for item in results if item.report is None)

    return ManualReportBulkResponse(
        client_id=client.id,
        client_name=client.name,
        generated_count=generated_count,
        failed_count=failed_count,
        needs_reconnect=needs_reconnect or any(item.needs_reconnect for item in results),
        results=results,
    )


def list_recent_reports(db: Session, *, limit: int = 10) -> list[ReportRead]:
    statement = (
        select(Report)
        .options(
            selectinload(Report.client),
            selectinload(Report.snapshots).selectinload(MetricSnapshot.ad_account),
        )
        .order_by(Report.created_at.desc(), Report.id.desc())
        .limit(limit)
    )

    reports: list[ReportRead] = []
    for report in db.scalars(statement).all():
        subject_name = report.client.name
        if report.accounts_count == 1 and report.snapshots:
            account = report.snapshots[0].ad_account
            if account is not None:
                subject_name = account.name

        reports.append(
            ReportRead(
                id=report.id,
                client_id=report.client_id,
                client_name=subject_name,
                report_type=report.report_type,
                status=report.status,
                period_start=report.period_start,
                period_end=report.period_end,
                currency=report.currency,
                accounts_count=report.accounts_count,
                metrics=ReportMetrics(**report.metrics),
                created_at=report.created_at,
            )
        )
    return reports
