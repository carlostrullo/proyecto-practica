import { toPng } from "html-to-image";
import { jsPDF } from "jspdf";
import pptxgen from "pptxgenjs";
import { Fragment, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import type { CSSProperties } from "react";

import type { AuthActions } from "./types";

type ReportTheme = {
  name: string;
  headingFont: string;
  bodyFont: string;
  labelFont: string;
  backgroundStart: string;
  backgroundEnd: string;
  backgroundGlow: string;
  text: string;
  muted: string;
  accent: string;
  accentSecondary: string;
  surface: string;
  surfaceStrong: string;
  pill: string;
  card: string;
  border: string;
  sealText: string;
};

type ReportTemplateAsset = {
  name: string;
  mimeType: string;
  svgText: string | null;
  theme: ReportTheme;
};

const defaultReportTheme: ReportTheme = {
  name: "Vision Nocturna",
  headingFont: "Sora",
  bodyFont: "Manrope",
  labelFont: "Sora",
  backgroundStart: "#050008",
  backgroundEnd: "#3A064C",
  backgroundGlow: "rgba(251, 74, 255, 0.2)",
  text: "#FFFFFF",
  muted: "#DCC4EA",
  accent: "#FB4AFF",
  accentSecondary: "#8F00FF",
  surface: "rgba(255, 255, 255, 0.08)",
  surfaceStrong: "rgba(255, 255, 255, 0.14)",
  pill: "rgba(255, 255, 255, 0.1)",
  card: "rgba(255, 255, 255, 0.09)",
  border: "rgba(251, 74, 255, 0.32)",
  sealText: "#FFFFFF",
};

const googleFontLoaded = new Set<string>();

type ClientRecord = {
  id: number;
  name: string;
};

type MetaAdAccountRecord = {
  id: number;
  meta_account_id: string;
  meta_account_ref: string | null;
  name: string;
  currency: string | null;
  is_selected: boolean;
};

type MetaConnectionRecord = {
  id: number;
  meta_user_name: string | null;
  meta_user_id: string | null;
  status: string;
};

type MetaOverviewRecord = {
  client_id: number;
  client_name: string;
  connection: MetaConnectionRecord | null;
  ad_accounts: MetaAdAccountRecord[];
};

type ReportMetricsRecord = {
  spend: number;
  impressions: number;
  reach: number;
  clicks: number;
  link_clicks: number;
  ctr: number;
  cpc: number;
  cpm: number;
  leads: number;
  messages: number;
  profile_visits: number;
  purchases: number;
  engagements: number;
  followers: number;
  reactions: number;
  comments: number;
  shares: number;
  saves: number;
  video_views: number;
  message_destinations: Record<string, number>;
  results: number;
  result_label: string;
  cost_per_result: number | null;
  cost_per_lead: number | null;
  engagement_rate: number;
};

type ReportAccountBreakdownRecord = {
  ad_account_id: number;
  meta_account_id: string;
  name: string;
  currency: string | null;
  metrics: ReportMetricsRecord;
  error: string | null;
};

type ReportAdBreakdownRecord = {
  ad_id: string | null;
  ad_name: string;
  adset_id: string | null;
  adset_name: string | null;
  campaign_id: string | null;
  campaign_name: string;
  objective_type: string;
  objective_label: string;
  optimization_goal: string | null;
  destination_type: string | null;
  message_destinations: string[];
  primary_metric_label: string;
  primary_metric_value: number;
  thumbnail_url: string | null;
  metrics: ReportMetricsRecord;
};

type ReportCampaignSectionRecord = {
  campaign_id: string | null;
  campaign_name: string;
  adset_id: string | null;
  adset_name: string | null;
  objective_type: string;
  objective_label: string;
  campaign_objective_label: string | null;
  optimization_goal: string | null;
  destination_type: string | null;
  message_destinations: string[];
  primary_metric_label: string;
  primary_metric_value: number;
  currency: string | null;
  metrics: ReportMetricsRecord;
  campaign_metrics: ReportMetricsRecord | null;
  ads: ReportAdBreakdownRecord[];
};

type ManualReportPreviewRecord = {
  id: number;
  client_id: number;
  client_name: string;
  report_type: string;
  status: string;
  period_start: string;
  period_end: string;
  currency: string | null;
  accounts_count: number;
  generated_at: string;
  metrics: ReportMetricsRecord;
  objective_label: string;
  insights: string[];
  recommendations: string[];
  account_breakdown: ReportAccountBreakdownRecord[];
  campaign_sections: ReportCampaignSectionRecord[];
  warnings: string[];
};

type ManualReportBulkItemRecord = {
  ad_account_id: number;
  meta_account_id: string;
  account_name: string;
  currency: string | null;
  report: ManualReportPreviewRecord | null;
  error: string | null;
  needs_reconnect: boolean;
};

type ManualReportBulkResponseRecord = {
  client_id: number;
  client_name: string;
  generated_count: number;
  failed_count: number;
  needs_reconnect: boolean;
  results: ManualReportBulkItemRecord[];
};

type ReportHistoryRecord = {
  id: number;
  client_id: number;
  client_name: string;
  period_start: string;
  period_end: string;
  currency: string | null;
  accounts_count: number;
  metrics: ReportMetricsRecord;
};

type ReportCampaignGroup = {
  key: string;
  campaignId: string | null;
  campaignName: string;
  campaignObjectiveLabel: string | null;
  objectiveType: string;
  objectiveLabel: string;
  currency: string | null;
  metrics: ReportMetricsRecord;
  messageDestinations: string[];
  sections: ReportCampaignSectionRecord[];
};


const emptyMetrics: ReportMetricsRecord = {
  spend: 0,
  impressions: 0,
  reach: 0,
  clicks: 0,
  link_clicks: 0,
  ctr: 0,
  cpc: 0,
  cpm: 0,
  leads: 0,
  messages: 0,
  profile_visits: 0,
  purchases: 0,
  engagements: 0,
  followers: 0,
  reactions: 0,
  comments: 0,
  shares: 0,
  saves: 0,
  video_views: 0,
  message_destinations: {},
  results: 0,
  result_label: "Resultados",
  cost_per_result: null,
  cost_per_lead: null,
  engagement_rate: 0,
};


function toDateInputValue(value: Date) {
  return value.toISOString().slice(0, 10);
}

function isValidDateInput(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00`);
  return !Number.isNaN(parsed.getTime()) && value === toDateInputValue(parsed);
}

function getReportDateError(since: string, until: string) {
  if (!isValidDateInput(since) || !isValidDateInput(until)) {
    return "Selecciona fechas validas para generar reportes.";
  }
  if (since > until) {
    return "La fecha inicial no puede ser posterior a la fecha final.";
  }
  return null;
}

function getDefaultReportSince() {
  const today = new Date();
  return toDateInputValue(new Date(today.getFullYear(), today.getMonth(), 1));
}

function getDefaultReportUntil() {
  return toDateInputValue(new Date());
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("es-CO").format(value);
}

function formatCurrency(value: number, currency: string | null) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: currency || "COP",
    maximumFractionDigits: currency === "USD" ? 2 : 0,
  }).format(value);
}

function formatCurrencyCode(currency: string | null) {
  return currency || "COP";
}

function formatPercent(value: number) {
  return `${new Intl.NumberFormat("es-CO", {
    maximumFractionDigits: 2,
  }).format(value)}%`;
}

function formatCompactNumber(value: number) {
  return new Intl.NumberFormat("es-CO", {
    notation: value >= 10000 ? "compact" : "standard",
    maximumFractionDigits: 1,
  }).format(value);
}

function formatGeneratedReportSummary(report: ManualReportPreviewRecord) {
  const generatedAt = new Date(report.generated_at);
  const generatedLabel = Number.isNaN(generatedAt.getTime())
    ? "fecha no disponible"
    : new Intl.DateTimeFormat("es-CO", {
        dateStyle: "long",
        timeStyle: "short",
        timeZone: "America/Bogota",
      }).format(generatedAt);

  return `Ultimo reporte: del ${report.period_start} al ${report.period_end}, generado el ${generatedLabel}`;
}

function safeFilePart(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}

function pptxColor(value: string | null | undefined, fallback: string) {
  if (!value) {
    return fallback;
  }

  const trimmed = value.trim();
  const hex = trimmed.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const value = hex[1];
    return value.length === 3
      ? value
          .split("")
          .map((char) => `${char}${char}`)
          .join("")
          .toUpperCase()
      : value.toUpperCase();
  }

  const rgb = trimmed.match(/^rgba?\(([^)]+)\)$/i);
  if (rgb) {
    const parts = rgb[1]
      .split(",")
      .slice(0, 3)
      .map((part) => Math.max(0, Math.min(255, Number.parseInt(part.trim(), 10) || 0)));
    return parts.map((part) => part.toString(16).padStart(2, "0")).join("").toUpperCase();
  }

  return fallback;
}

function pptxFontFace(value: string, fallback: string) {
  return value.split(",")[0].replace(/["']/g, "").trim() || fallback;
}

function escapeSvgText(value: string) {
  return value
    .split("&").join("&amp;")
    .split("<").join("&lt;")
    .split(">").join("&gt;")
    .split('"').join("&quot;");
}

function replaceTemplateText(svg: string, candidates: string[], value: string) {
  return candidates.reduce(
    (current, candidate) => current.split(candidate).join(escapeSvgText(value)),
    svg,
  );
}

function readTextFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => {
      reject(new Error("No se pudo leer la plantilla seleccionada."));
    };
    reader.onload = () => {
      resolve(String(reader.result ?? ""));
    };
    reader.readAsText(file);
  });
}

function getTemplateAttr(source: string, attr: string) {
  const match = source.match(new RegExp(`${attr}="([^"]+)"`));
  return match?.[1] ?? null;
}

function normalizeTheme(input: Partial<ReportTheme>) {
  return {
    ...defaultReportTheme,
    ...input,
  };
}

function parseThemeFromSvg(svgText: string, fallbackName: string): ReportTheme {
  return normalizeTheme({
    name: getTemplateAttr(svgText, "data-template-name") ?? fallbackName,
    headingFont: getTemplateAttr(svgText, "data-template-font-heading") ?? undefined,
    bodyFont: getTemplateAttr(svgText, "data-template-font-body") ?? undefined,
    labelFont: getTemplateAttr(svgText, "data-template-font-label") ?? undefined,
    backgroundStart: getTemplateAttr(svgText, "data-template-bg-start") ?? undefined,
    backgroundEnd: getTemplateAttr(svgText, "data-template-bg-end") ?? undefined,
    backgroundGlow: getTemplateAttr(svgText, "data-template-bg-glow") ?? undefined,
    text: getTemplateAttr(svgText, "data-template-text") ?? undefined,
    muted: getTemplateAttr(svgText, "data-template-muted") ?? undefined,
    accent: getTemplateAttr(svgText, "data-template-accent") ?? undefined,
    accentSecondary: getTemplateAttr(svgText, "data-template-accent-secondary") ?? undefined,
    surface: getTemplateAttr(svgText, "data-template-surface") ?? undefined,
    surfaceStrong: getTemplateAttr(svgText, "data-template-surface-strong") ?? undefined,
    pill: getTemplateAttr(svgText, "data-template-pill") ?? undefined,
    card: getTemplateAttr(svgText, "data-template-card") ?? undefined,
    border: getTemplateAttr(svgText, "data-template-border") ?? undefined,
    sealText: getTemplateAttr(svgText, "data-template-seal-text") ?? undefined,
  });
}

function parseThemeFromJson(raw: string, fallbackName: string): ReportTheme {
  const payload = JSON.parse(raw) as Partial<ReportTheme>;
  return normalizeTheme({
    ...payload,
    name: payload.name ?? fallbackName,
  });
}

async function readTemplateAsset(file: File): Promise<ReportTemplateAsset> {
  const fileName = file.name.toLowerCase();
  const isSvg = file.type === "image/svg+xml" || fileName.endsWith(".svg");
  const isJson = file.type === "application/json" || fileName.endsWith(".json");

  if (!isSvg && !isJson) {
    throw new Error("La plantilla debe ser SVG o JSON para aplicar colores y tipografias al informe.");
  }

  const raw = await readTextFile(file);
  const theme = isSvg ? parseThemeFromSvg(raw, file.name) : parseThemeFromJson(raw, file.name);
  return {
    name: theme.name,
    mimeType: file.type || (isSvg ? "image/svg+xml" : "application/json"),
    svgText: isSvg ? raw : null,
    theme,
  };
}

function isRealTalentTemplate(template: ReportTemplateAsset | null) {
  return template?.theme.name.trim().toLowerCase() === "real talent";
}

function buildTemplateSvg(
  template: ReportTemplateAsset | null,
  report: ManualReportPreviewRecord,
  title: string,
  agency: string,
) {
  if (!template?.svgText) {
    return null;
  }

  let svg = template.svgText;
  const periodLabel = `${report.period_start} / ${report.period_end} / Moneda ${formatCurrencyCode(report.currency)}`;
  svg = replaceTemplateText(svg, [
    "NOMBRE DE LA AGENCIA",
    "AGENCIA / MARCA",
    "AGENCIA / GROWTH PARTNER",
    "AGENCIA PERFORMANCE",
    "AGENCIA / CLINICA",
  ], agency);
  svg = replaceTemplateText(svg, [
    "Titulo editable del reporte",
    "Titulo del reporte",
    "TITULO DEL REPORTE",
  ], title);
  svg = replaceTemplateText(svg, [
    "Periodo / Moneda / Objetivo principal",
    "Periodo / Objetivo / Moneda",
    "Periodo / Objetivo principal / Moneda",
    "Periodo / Canal / Moneda",
  ], periodLabel);
  svg = replaceTemplateText(svg, ["00.000"], formatNumber(report.metrics.reach));
  svg = replaceTemplateText(svg, ["000"], formatNumber(report.metrics.results));
  svg = replaceTemplateText(svg, ["$0"], formatCurrency(report.metrics.spend, report.currency));
  svg = replaceTemplateText(svg, ["00K"], formatCompactNumber(report.metrics.reach));
  return svg;
}

function fontStack(font: string, fallback: string) {
  if (font.includes(",")) {
    return font;
  }
  return `"${font}", ${fallback}`;
}

function getThemeStyle(theme: ReportTheme): CSSProperties {
  return {
    "--report-heading-font": fontStack(theme.headingFont, "Segoe UI, sans-serif"),
    "--report-body-font": fontStack(theme.bodyFont, "Segoe UI, sans-serif"),
    "--report-label-font": fontStack(theme.labelFont, "Segoe UI, sans-serif"),
    "--report-bg-start": theme.backgroundStart,
    "--report-bg-end": theme.backgroundEnd,
    "--report-bg-glow": theme.backgroundGlow,
    "--report-text": theme.text,
    "--report-muted": theme.muted,
    "--report-accent": theme.accent,
    "--report-accent-secondary": theme.accentSecondary,
    "--report-surface": theme.surface,
    "--report-surface-strong": theme.surfaceStrong,
    "--report-pill": theme.pill,
    "--report-card": theme.card,
    "--report-border": theme.border,
    "--report-seal-text": theme.sealText,
  } as CSSProperties;
}

function loadGoogleFont(font: string) {
  const family = font.split(",")[0].replace(/["']/g, "").trim();
  const systemFonts = new Set([
    "Arial",
    "Arial Black",
    "Aptos",
    "Georgia",
    "Impact",
    "Palatino Linotype",
    "Segoe UI",
    "Times New Roman",
    "Trebuchet MS",
  ]);
  if (!family || systemFonts.has(family) || googleFontLoaded.has(family)) {
    return;
  }

  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=${family
    .split(" ")
    .join("+")}:wght@400;500;600;700;800;900&display=swap`;
  document.head.appendChild(link);
  googleFontLoaded.add(family);
}

function getResultLabel(metrics: ReportMetricsRecord) {
  return metrics.result_label || "Resultados";
}

function getObjectiveFromResultLabel(label: string) {
  const normalized = label.toLowerCase();
  if (normalized.includes("conversaciones")) {
    return "messages";
  }
  if (normalized.includes("instagram")) {
    return "community";
  }
  if (normalized.includes("perfil")) {
    return "profile_visits";
  }
  if (normalized.includes("lead") || normalized.includes("potenciales")) {
    return "leads";
  }
  if (normalized.includes("compra")) {
    return "sales";
  }
  if (normalized.includes("interacciones")) {
    return "engagement";
  }
  return "traffic";
}

function getReportObjectiveType(report: ManualReportPreviewRecord) {
  return report.campaign_sections[0]?.objective_type ?? getObjectiveFromResultLabel(report.metrics.result_label);
}

function getObjectiveResultLabel(objectiveType: string) {
  const labels: Record<string, string> = {
    messages: "Conversaciones iniciadas",
    community: "Visitas al perfil de Instagram",
    profile_visits: "Visitas al perfil",
    leads: "Clientes potenciales (formulario)",
    sales: "Compras",
    engagement: "Interacciones",
    traffic: "Clics en enlace",
  };
  return labels[objectiveType] ?? "Clics en enlace";
}

function getObjectiveResultValue(metrics: ReportMetricsRecord, objectiveType: string) {
  if (objectiveType === "messages") {
    return metrics.messages;
  }
  if (objectiveType === "community") {
    return metrics.profile_visits;
  }
  if (objectiveType === "profile_visits") {
    return metrics.profile_visits;
  }
  if (objectiveType === "leads") {
    return metrics.leads;
  }
  if (objectiveType === "sales") {
    return metrics.purchases;
  }
  if (objectiveType === "engagement") {
    return metrics.engagements;
  }
  return metrics.clicks;
}

function applyObjectiveToMetricRecord(metrics: ReportMetricsRecord, objectiveType: string): ReportMetricsRecord {
  const results = getObjectiveResultValue(metrics, objectiveType);
  return {
    ...metrics,
    results,
    result_label: getObjectiveResultLabel(objectiveType),
    cost_per_result: results > 0 ? Number((metrics.spend / results).toFixed(2)) : null,
    engagement_rate: metrics.reach > 0 ? Number(((metrics.clicks / metrics.reach) * 100).toFixed(2)) : 0,
  };
}

function mergeDestinationMetrics(
  left: Record<string, number> = {},
  right: Record<string, number> = {},
) {
  const merged: Record<string, number> = { ...left };
  Object.entries(right).forEach(([key, value]) => {
    merged[key] = (merged[key] ?? 0) + Number(value ?? 0);
  });
  return merged;
}

function addMetricRecords(
  left: ReportMetricsRecord,
  right: ReportMetricsRecord,
  objectiveType = getObjectiveFromResultLabel(right.result_label || left.result_label),
): ReportMetricsRecord {
  const spend = Number((left.spend + right.spend).toFixed(2));
  const impressions = left.impressions + right.impressions;
  const clicks = left.clicks + right.clicks;
  const linkClicks = left.link_clicks + right.link_clicks;
  const leads = left.leads + right.leads;

  return applyObjectiveToMetricRecord(
    {
      ...emptyMetrics,
      spend,
      impressions,
      reach: left.reach + right.reach,
      clicks,
      link_clicks: linkClicks,
      ctr: impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : 0,
      cpc: clicks > 0 ? Number((spend / clicks).toFixed(2)) : 0,
      cpm: impressions > 0 ? Number(((spend / impressions) * 1000).toFixed(2)) : 0,
      leads,
      messages: left.messages + right.messages,
      profile_visits: left.profile_visits + right.profile_visits,
      purchases: left.purchases + right.purchases,
      engagements: left.engagements + right.engagements,
      followers: left.followers + right.followers,
      reactions: left.reactions + right.reactions,
      comments: left.comments + right.comments,
      shares: left.shares + right.shares,
      saves: left.saves + right.saves,
      video_views: left.video_views + right.video_views,
      message_destinations: mergeDestinationMetrics(left.message_destinations, right.message_destinations),
      cost_per_lead: leads > 0 ? Number((spend / leads).toFixed(2)) : null,
    },
    objectiveType,
  );
}

function getSectionKey(reportId: number, section: ReportCampaignSectionRecord) {
  return `${reportId}:${section.adset_id ?? section.adset_name ?? section.campaign_id ?? section.campaign_name}`;
}

function isProfileVisitOptimizedSection(section: ReportCampaignSectionRecord) {
  const haystack = [
    section.objective_type,
    section.objective_label,
    section.primary_metric_label,
    section.optimization_goal,
    section.destination_type,
    section.campaign_objective_label,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return (
    section.objective_type === "profile_visits" ||
    section.objective_type === "community" ||
    haystack.includes("profile") ||
    haystack.includes("perfil")
  );
}

function getAdjustedSection(
  report: ManualReportPreviewRecord,
  section: ReportCampaignSectionRecord,
  followerOverrides: Record<string, number>,
) {
  if (!isProfileVisitOptimizedSection(section)) {
    return section;
  }

  const sectionKey = getSectionKey(report.id, section);
  const overriddenFollowers = followerOverrides[sectionKey];

  if (overriddenFollowers === undefined) {
    return section;
  }

  return {
    ...section,
    metrics: {
      ...section.metrics,
      followers: overriddenFollowers,
    },
  };
}

function buildCampaignGroups(
  report: ManualReportPreviewRecord,
  followerOverrides: Record<string, number> = {},
): ReportCampaignGroup[] {
  const groups = new Map<string, ReportCampaignGroup>();

  report.campaign_sections.forEach((section) => {
    const adjustedSection = getAdjustedSection(report, section, followerOverrides);
    const key = adjustedSection.campaign_id ?? adjustedSection.campaign_name;
    const objectiveType = adjustedSection.objective_type;

    if (!groups.has(key)) {
      groups.set(key, {
        key,
        campaignId: adjustedSection.campaign_id,
        campaignName: adjustedSection.campaign_name,
        campaignObjectiveLabel: adjustedSection.campaign_objective_label,
        objectiveType,
        objectiveLabel: formatMetaConfigLabel(adjustedSection.campaign_objective_label) ?? adjustedSection.objective_label,
        currency: adjustedSection.currency ?? report.currency,
        metrics: applyObjectiveToMetricRecord({ ...emptyMetrics }, objectiveType),
        messageDestinations: [],
        sections: [],
      });
    }

    const group = groups.get(key);
    if (!group) {
      return;
    }

    group.sections.push(adjustedSection);
    group.messageDestinations = Array.from(
      new Set([...group.messageDestinations, ...(adjustedSection.message_destinations ?? [])]),
    );
    group.metrics = addMetricRecords(group.metrics, adjustedSection.metrics, group.objectiveType);
  });

  return Array.from(groups.values())
    .map((group) => {
      if (!["community", "profile_visits"].includes(group.objectiveType)) {
        return group;
      }

      const followers = group.sections.reduce((total, section) => total + section.metrics.followers, 0);
      if (followers <= 0) {
        return group;
      }

      return {
        ...group,
        metrics: applyObjectiveToMetricRecord(
          {
            ...group.metrics,
            followers,
          },
          group.objectiveType,
        ),
      };
    })
    .sort((left, right) => right.metrics.spend - left.metrics.spend);
}

function getReportHierarchicalMetrics(
  report: ManualReportPreviewRecord,
  followerOverrides: Record<string, number> = {},
) {
  const groups = buildCampaignGroups(report, followerOverrides);
  if (!groups.length) {
    return report.metrics;
  }

  return groups.reduce(
    (totals, campaign) => addMetricRecords(totals, campaign.metrics, getReportObjectiveType(report)),
    applyObjectiveToMetricRecord({ ...emptyMetrics }, getReportObjectiveType(report)),
  );
}

function formatDestinationLabel(value: string) {
  const normalized = value.toLowerCase();
  if (normalized === "whatsapp") {
    return "WhatsApp";
  }
  if (normalized === "instagram") {
    return "Instagram";
  }
  if (normalized === "messenger") {
    return "Messenger";
  }
  return value;
}

function formatMetaConfigLabel(value: string | null) {
  if (!value) {
    return null;
  }

  const normalized = value.trim().toUpperCase();
  const labels: Record<string, string> = {
    CONVERSATIONS: "conversaciones",
    IMPRESSIONS: "impresiones",
    INSTAGRAM_DIRECT: "Instagram Direct",
    LANDING_PAGE_VIEWS: "visitas a landing",
    LEAD_GENERATION: "leads",
    LINK_CLICKS: "clics en enlace",
    MESSAGING_CONVERSATION_STARTED: "conversaciones iniciadas",
    MESSAGING_INSTAGRAM_DIRECT: "Instagram Direct",
    MESSENGER: "Messenger",
    OFFSITE_CONVERSIONS: "conversiones",
    OUTCOME_ENGAGEMENT: "interaccion",
    OUTCOME_LEADS: "clientes potenciales",
    OUTCOME_SALES: "ventas",
    OUTCOME_TRAFFIC: "trafico",
    PAGE_LIKES: "me gusta de pagina",
    POST_ENGAGEMENT: "interacciones",
    PROFILE_VISITS: "visitas al perfil",
    REACH: "alcance",
    THRUPLAY: "reproducciones de video",
    WHATSAPP: "WhatsApp",
  };

  if (labels[normalized]) {
    return labels[normalized];
  }

  return normalized
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function buildAdsetContextText(section: ReportCampaignSectionRecord) {
  const campaignObjective = formatMetaConfigLabel(section.campaign_objective_label);
  const optimizationGoal = formatMetaConfigLabel(section.optimization_goal);
  const destinationType = formatMetaConfigLabel(section.destination_type);
  const context = [
    `Campaña: ${section.campaign_name}`,
    campaignObjective ? `objetivo macro ${campaignObjective}` : null,
    optimizationGoal ? `optimizacion ${optimizationGoal}` : null,
    destinationType ? `destino ${destinationType}` : null,
  ].filter(Boolean);

  return `${context.join(" / ")}. El informe prioriza ${section.primary_metric_label.toLowerCase()} segun la configuracion del conjunto de anuncios.`;
}

function buildMessageDestinationPills(metrics: ReportMetricsRecord, destinations: string[] = []) {
  const ordered = ["messenger", "instagram", "whatsapp"];
  const destinationTotals = metrics.message_destinations ?? {};
  const normalizedDestinations = destinations.map((destination) => destination.toLowerCase());
  const shouldUseSingleInferredDestination =
    Object.keys(destinationTotals).length === 0 && normalizedDestinations.length === 1;
  const knownDestinations = new Set([
    ...(shouldUseSingleInferredDestination ? normalizedDestinations : []),
    ...Object.keys(destinationTotals).map((destination) => destination.toLowerCase()),
  ]);

  return ordered
    .filter((destination) => knownDestinations.has(destination))
    .map((destination) => ({
      label: formatDestinationLabel(destination),
      value: formatNumber(destinationTotals[destination] ?? metrics.messages ?? metrics.results ?? 0),
    }));
}

function getFocusedMetricPills(
  metrics: ReportMetricsRecord,
  currency: string | null,
  objectiveType: string,
  destinations: string[] = [],
) {
  const baseByObjective: Record<string, { label: string; value: string }[]> = {
    messages: [
      { label: "Alcance", value: formatNumber(metrics.reach) },
      { label: "Conversaciones iniciadas", value: formatNumber(metrics.messages || metrics.results) },
      {
        label: "Costo por conversación",
        value: metrics.cost_per_result ? formatCurrency(metrics.cost_per_result, currency) : "Sin datos",
      },
      { label: "Clics en enlace", value: formatNumber(metrics.clicks) },
      { label: "CTR enlace", value: formatPercent(metrics.ctr) },
      { label: "Inversión", value: formatCurrency(metrics.spend, currency) },
    ],
    community: [
      { label: "Alcance", value: formatNumber(metrics.reach) },
      { label: "Visitas al perfil de Instagram", value: formatNumber(metrics.profile_visits || metrics.results) },
      { label: "Interacciones", value: formatNumber(metrics.engagements) },
      { label: "Nuevos seguidores", value: formatNumber(metrics.followers) },
      { label: "Reacciones", value: formatNumber(metrics.reactions) },
      { label: "Comentarios", value: formatNumber(metrics.comments) },
    ],
    profile_visits: [
      { label: "Alcance", value: formatNumber(metrics.reach) },
      { label: "Visitas al perfil de Instagram", value: formatNumber(metrics.profile_visits || metrics.results) },
      { label: "Nuevos seguidores", value: formatNumber(metrics.followers) },
      {
        label: "Costo por visita",
        value: metrics.cost_per_result ? formatCurrency(metrics.cost_per_result, currency) : "Sin datos",
      },
      { label: "Clics en enlace", value: formatNumber(metrics.clicks) },
      { label: "CTR enlace", value: formatPercent(metrics.ctr) },
      { label: "Inversión", value: formatCurrency(metrics.spend, currency) },
    ],
    leads: [
      { label: "Alcance", value: formatNumber(metrics.reach) },
      { label: "Clientes potenciales", value: formatNumber(metrics.leads || metrics.results) },
      {
        label: "Costo por cliente potencial",
        value: metrics.cost_per_result ? formatCurrency(metrics.cost_per_result, currency) : "Sin datos",
      },
      { label: "Clics en enlace", value: formatNumber(metrics.clicks) },
      { label: "CTR enlace", value: formatPercent(metrics.ctr) },
      { label: "Inversión", value: formatCurrency(metrics.spend, currency) },
    ],
    engagement: [
      { label: "Alcance", value: formatNumber(metrics.reach) },
      { label: "Interacciones", value: formatNumber(metrics.engagements || metrics.results) },
      { label: "Reacciones", value: formatNumber(metrics.reactions) },
      { label: "Comentarios", value: formatNumber(metrics.comments) },
      { label: "Compartidos", value: formatNumber(metrics.shares) },
      { label: "Guardados", value: formatNumber(metrics.saves) },
    ],
    sales: [
      { label: "Alcance", value: formatNumber(metrics.reach) },
      { label: "Compras", value: formatNumber(metrics.purchases || metrics.results) },
      {
        label: "Costo por compra",
        value: metrics.cost_per_result ? formatCurrency(metrics.cost_per_result, currency) : "Sin datos",
      },
      { label: "Clics en enlace", value: formatNumber(metrics.clicks) },
      { label: "CTR enlace", value: formatPercent(metrics.ctr) },
      { label: "Inversión", value: formatCurrency(metrics.spend, currency) },
    ],
    traffic: [
      { label: "Alcance", value: formatNumber(metrics.reach) },
      { label: "Clics en enlace", value: formatNumber(metrics.clicks || metrics.results) },
      { label: "CTR enlace", value: formatPercent(metrics.ctr) },
      { label: "Impresiones", value: formatNumber(metrics.impressions) },
      { label: "CPC enlace", value: formatCurrency(metrics.cpc, currency) },
      { label: "Inversión", value: formatCurrency(metrics.spend, currency) },
    ],
  };

  return baseByObjective[objectiveType] ?? baseByObjective.traffic;
}

function getReportMetricPills(report: ManualReportPreviewRecord) {
  const destinations = report.campaign_sections.flatMap((section) => section.message_destinations ?? []);
  return getFocusedMetricPills(report.metrics, report.currency, getReportObjectiveType(report), destinations);
}

function getCampaignMetricPills(section: ReportCampaignSectionRecord, fallbackCurrency: string | null) {
  return getFocusedMetricPills(
    section.metrics,
    section.currency ?? fallbackCurrency,
    section.objective_type,
    section.message_destinations,
  );
}

function getAdMetricPills(ad: ReportAdBreakdownRecord) {
  if (ad.objective_type === "community") {
    return [
      { label: "Alcance", value: formatCompactNumber(ad.metrics.reach) },
      { label: "Visitas perfil", value: formatCompactNumber(ad.metrics.profile_visits || ad.primary_metric_value) },
      { label: "Interacciones", value: formatCompactNumber(ad.metrics.engagements) },
    ];
  }

  if (ad.objective_type === "messages") {
    return [
      { label: "Alcance", value: formatCompactNumber(ad.metrics.reach) },
      { label: "Conversaciones", value: formatCompactNumber(ad.metrics.messages || ad.primary_metric_value) },
      { label: "Clics enlace", value: formatCompactNumber(ad.metrics.clicks) },
    ];
  }

  return [
    { label: "Alcance", value: formatCompactNumber(ad.metrics.reach) },
    { label: "Clics enlace", value: formatCompactNumber(ad.metrics.clicks) },
    { label: ad.primary_metric_label, value: formatCompactNumber(ad.primary_metric_value) },
  ];
}

function requiresPlatformLogin(value: string | null) {
  if (!value) {
    return false;
  }

  const normalized = value.toLowerCase();
  return ["inicia sesion", "sesion", "credenciales", "unauthorized", "401", "access token", "oauth"].some(
    (token) => normalized.includes(token),
  );
}


export function ReportsPage({ auth }: { auth: AuthActions }) {
  const reportDocumentRef = useRef<HTMLDivElement | null>(null);
  const reportSinceInputRef = useRef<HTMLInputElement | null>(null);
  const reportUntilInputRef = useRef<HTMLInputElement | null>(null);
  const [connections, setConnections] = useState<ClientRecord[]>([]);
  const [connectionLabels, setConnectionLabels] = useState<Record<number, string>>({});
  const [reports, setReports] = useState<ReportHistoryRecord[]>([]);
  const [selectedConnectionId, setSelectedConnectionId] = useState<number | null>(null);
  const [metaOverview, setMetaOverview] = useState<MetaOverviewRecord | null>(null);
  const [selectedAccountIds, setSelectedAccountIds] = useState<number[]>([]);
  const [reportSince, setReportSince] = useState(getDefaultReportSince());
  const [reportUntil, setReportUntil] = useState(getDefaultReportUntil());
  const [includeInactiveWithResults, setIncludeInactiveWithResults] = useState(true);
  const [reportResults, setReportResults] = useState<ManualReportBulkItemRecord[]>([]);
  const [openReport, setOpenReport] = useState<ManualReportPreviewRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMeta, setIsLoadingMeta] = useState(false);
  const [isLoadingStoredReports, setIsLoadingStoredReports] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatingAccountIds, setGeneratingAccountIds] = useState<number[]>([]);
  const [exportingReportId, setExportingReportId] = useState<number | null>(null);
  const [exportingPptxMode, setExportingPptxMode] = useState<"visual" | "editable" | null>(null);
  const [isStartingLogin, setIsStartingLogin] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsReconnect, setNeedsReconnect] = useState(false);
  const [reportTitles, setReportTitles] = useState<Record<number, string>>({});
  const [agencyNames, setAgencyNames] = useState<Record<number, string>>({});
  const [followerOverrides, setFollowerOverrides] = useState<Record<string, number>>({});
  const [templateNamesByAccount, setTemplateNamesByAccount] = useState<Record<number, string>>({});
  const [templateAssetsByAccount, setTemplateAssetsByAccount] = useState<Record<number, ReportTemplateAsset>>({});
  const [templateAssetsByReport, setTemplateAssetsByReport] = useState<Record<number, ReportTemplateAsset>>({});

  const requestApi = async <T,>(path: string, init?: RequestInit): Promise<T> => {
    const token = await auth.getAccessToken();
    if (!token) {
      throw new Error("No se pudo validar la sesion.");
    }

    const response = await fetch(`${auth.apiBaseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init?.headers ?? {}),
      },
    });

    const raw = await response.text();
    const payload = raw ? (JSON.parse(raw) as T & { detail?: string }) : null;

    if (!response.ok) {
      const detail =
        payload && typeof payload === "object" && "detail" in payload
          ? payload.detail
          : null;
      throw new Error(detail ?? "No se pudo completar la solicitud.");
    }

    return payload as T;
  };

  const loadReports = async () => {
    const payload = await requestApi<ReportHistoryRecord[]>("/reports/recent");
    setReports(payload);
  };

  const loadConnections = async () => {
    const payload = await requestApi<ClientRecord[]>("/clients");
    setConnections(payload);

    const labelEntries = await Promise.all(
      payload.map(async (connection) => {
        try {
          const overview = await requestApi<MetaOverviewRecord>(`/clients/${connection.id}/meta`);
          const ownerName = overview.connection?.meta_user_name?.trim();
          return [
            connection.id,
            ownerName || "Titular no disponible",
          ] as const;
        } catch {
          return [connection.id, "Titular no disponible"] as const;
        }
      }),
    );
    setConnectionLabels(Object.fromEntries(labelEntries));

    setSelectedConnectionId((current) => {
      if (current && payload.some((connection) => connection.id === current)) {
        return current;
      }
      return payload[0]?.id ?? null;
    });
  };

  const loadMetaOverview = async (connectionId: number) => {
    setIsLoadingMeta(true);
    setError(null);

    try {
      const payload = await requestApi<MetaOverviewRecord>(`/clients/${connectionId}/meta`);
      setMetaOverview(payload);
      setSelectedAccountIds(
        payload.ad_accounts
          .filter((account) => account.is_selected)
          .map((account) => account.id),
      );
      setReportResults([]);
      setOpenReport(null);
      setNeedsReconnect(false);
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudieron cargar los clientes importados desde Meta.";
      setMetaOverview(null);
      setSelectedAccountIds([]);
      setError(message);
      setNeedsReconnect(requiresPlatformLogin(message));
    } finally {
      setIsLoadingMeta(false);
    }
  };

  useEffect(() => {
    const loadInitialData = async () => {
      setIsLoading(true);
      setError(null);

      try {
        await Promise.all([loadConnections(), loadReports()]);
      } catch (requestError) {
        const message =
          requestError instanceof Error
            ? requestError.message
            : "No se pudo preparar la vista de reportes.";
        setError(message);
      } finally {
        setIsLoading(false);
      }
    };

    void loadInitialData();
  }, []);

  useEffect(() => {
    if (selectedConnectionId) {
      void loadMetaOverview(selectedConnectionId);
    } else {
      setMetaOverview(null);
      setSelectedAccountIds([]);
    }
  }, [selectedConnectionId]);

  const selectedConnection =
    connections.find((connection) => connection.id === selectedConnectionId) ?? null;
  const importedClients = metaOverview?.ad_accounts ?? [];
  const reconnectIsVisible = needsReconnect || requiresPlatformLogin(error);
  const reportDateError = getReportDateError(reportSince, reportUntil);

  const openDatePicker = (input: HTMLInputElement | null) => {
    if (!input) {
      return;
    }

    input.focus();
    const pickerInput = input as HTMLInputElement & { showPicker?: () => void };
    try {
      pickerInput.showPicker?.();
    } catch {
      input.click();
    }
  };

  const loadStoredReports = async () => {
    if (!selectedConnection || importedClients.length === 0 || reportDateError) {
      setReportResults([]);
      return;
    }

    setIsLoadingStoredReports(true);
    setReportResults([]);

    try {
      const query = new URLSearchParams({
        client_id: String(selectedConnection.id),
        since: reportSince,
        until: reportUntil,
      });
      importedClients.forEach((account) => {
        query.append("account_ids", String(account.id));
      });

      const payload = await requestApi<ManualReportBulkResponseRecord>(`/reports/manual/stored?${query}`);
      setReportResults(payload.results);
      setTemplateAssetsByReport((current) => {
        const next = { ...current };
        payload.results.forEach((item) => {
          const template = templateAssetsByAccount[item.ad_account_id];
          if (item.report && template) {
            next[item.report.id] = template;
          }
        });
        return next;
      });
      setNeedsReconnect(payload.needs_reconnect);
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudieron cargar los reportes guardados.";
      setError(message);
      setNeedsReconnect(requiresPlatformLogin(message));
    } finally {
      setIsLoadingStoredReports(false);
    }
  };

  useEffect(() => {
    if (!selectedConnection || importedClients.length === 0) {
      setReportResults([]);
      return;
    }

    void loadStoredReports();
  }, [selectedConnectionId, metaOverview, reportSince, reportUntil]);

  const getReportTitle = (report: ManualReportPreviewRecord) =>
    reportTitles[report.id] ?? report.client_name;

  const getAgencyName = (report: ManualReportPreviewRecord) =>
    agencyNames[report.id] ?? "Altinea Growth Partner";

  const updateReportTitle = (reportId: number, value: string) => {
    setReportTitles((current) => ({
      ...current,
      [reportId]: value,
    }));
  };

  const updateAgencyName = (reportId: number, value: string) => {
    setAgencyNames((current) => ({
      ...current,
      [reportId]: value,
    }));
  };

  const downloadReportPdf = async (report: ManualReportPreviewRecord) => {
    const reportDocument = reportDocumentRef.current;
    const slideElements = reportDocument
      ? Array.from(reportDocument.querySelectorAll<HTMLElement>(".reports-v2__report-slide"))
      : [];

    if (!slideElements.length || !reportDocument) {
      setError("Abre el reporte para exportar sus laminas.");
      return;
    }

    setExportingReportId(report.id);
    setExportingPptxMode("visual");
    setError(null);

    try {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }

      reportDocument.classList.add("is-exporting-report-clean");
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });

      const slideWidth = 13.333;
      const slideHeight = 7.5;
      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "in",
        format: [slideWidth, slideHeight],
      });
      pdf.setProperties({
        author: "Altinea Reporting",
        subject: `${report.client_name} / ${report.period_start} - ${report.period_end}`,
        title: getReportTitle(report),
        creator: getAgencyName(report),
      });
      const transparentPixel =
        "data:image/svg+xml;charset=utf-8," +
        encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');

      for (const [index, slideElement] of slideElements.entries()) {
        const image = await toPng(slideElement, {
          cacheBust: true,
          pixelRatio: 2,
          imagePlaceholder: transparentPixel,
          backgroundColor: getComputedStyle(slideElement).backgroundColor,
        });
        const bounds = slideElement.getBoundingClientRect();
        const imageRatio = bounds.width / bounds.height;
        const slideRatio = slideWidth / slideHeight;

        if (index > 0) {
          pdf.addPage([slideWidth, slideHeight], "landscape");
        }

        if (imageRatio > slideRatio) {
          const height = slideWidth / imageRatio;
          pdf.addImage(image, "PNG", 0, (slideHeight - height) / 2, slideWidth, height);
        } else {
          const width = slideHeight * imageRatio;
          pdf.addImage(image, "PNG", (slideWidth - width) / 2, 0, width, slideHeight);
        }
      }

      const filename = [
        "reporte-meta-ads",
        safeFilePart(report.client_name) || String(report.id),
        report.period_start,
        report.period_end,
      ].join("-");
      pdf.save(`${filename}.pdf`);
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo exportar el reporte.";
      setError(message);
    } finally {
      reportDocument?.classList.remove("is-exporting-report-clean");
      setExportingReportId(null);
      setExportingPptxMode(null);
    }
  };

  const downloadEditableReportPptxNativeDraft = async (report: ManualReportPreviewRecord) => {
    setExportingReportId(report.id);
    setExportingPptxMode("editable");
    setError(null);

    try {
      const theme = getReportTheme(report);
      const colors = {
        bg: pptxColor(theme.backgroundStart, "26002F"),
        bg2: pptxColor(theme.backgroundEnd, "3A064C"),
        text: pptxColor(theme.text, "FFFFFF"),
        muted: pptxColor(theme.muted, "DCC4EA"),
        accent: pptxColor(theme.accent, "FB4AFF"),
        accentSecondary: pptxColor(theme.accentSecondary, "8F00FF"),
        border: pptxColor(theme.border, "8D3A95"),
        card: "3D1248",
        cardSoft: "552562",
        pill: "52205E",
        white: "FFFFFF",
      };
      const fonts = {
        heading: pptxFontFace(theme.headingFont, "Aptos Display"),
        body: pptxFontFace(theme.bodyFont, "Aptos"),
        label: pptxFontFace(theme.labelFont, "Aptos"),
      };
      const presentation = new pptxgen();
      presentation.layout = "LAYOUT_WIDE";
      presentation.author = getAgencyName(report);
      presentation.company = getAgencyName(report);
      presentation.subject = `${report.client_name} / ${report.period_start} - ${report.period_end}`;
      presentation.title = getReportTitle(report);
      const shapeType = presentation.ShapeType;
      const slideWidth = 13.333;
      const slideHeight = 7.5;
      const canvas = {
        x: 0.28,
        y: 0.34,
        w: slideWidth - 0.56,
        h: slideHeight - 0.68,
      };
      const content = {
        x: 0.78,
        y: 0.78,
        w: slideWidth - 1.56,
        right: slideWidth - 0.78,
        bottom: slideHeight - 0.72,
      };
      const reportMetrics = getReportHierarchicalMetrics(report, followerOverrides);
      const campaignGroups = buildCampaignGroups(report, followerOverrides);
      const addText = (
        slide: ReturnType<typeof presentation.addSlide>,
        text: string,
        x: number,
        y: number,
        w: number,
        h: number,
        options: Record<string, unknown> = {},
      ) => {
        slide.addText(text, {
          x,
          y,
          w,
          h,
          margin: 0.02,
          breakLine: false,
          fit: "shrink",
          fontFace: fonts.body,
          fontSize: 12,
          color: colors.text,
          ...options,
        });
      };
      const addBackground = (slide: ReturnType<typeof presentation.addSlide>) => {
        slide.background = { color: colors.white };
        slide.addShape(shapeType.roundRect, {
          x: canvas.x,
          y: canvas.y,
          w: canvas.w,
          h: canvas.h,
          rectRadius: 0.18,
          fill: { color: colors.bg },
          line: { color: colors.border, transparency: 45, width: 0.8 },
        });
        slide.addShape(shapeType.roundRect, {
          x: canvas.x,
          y: canvas.y,
          w: canvas.w,
          h: canvas.h,
          rectRadius: 0.18,
          fill: { color: colors.bg2, transparency: 68 },
          line: { color: colors.bg2, transparency: 100 },
        });
      };
      const addHeader = (
        slide: ReturnType<typeof presentation.addSlide>,
        eyebrow: string,
        title: string,
        body?: string,
      ) => {
        addText(slide, eyebrow.toUpperCase(), content.x, content.y, 6.35, 0.24, {
          fontFace: fonts.label,
          fontSize: 7.5,
          bold: true,
          color: colors.accent,
          charSpace: 1.3,
        });
        addText(slide, title, content.x, content.y + 0.3, 8.85, 0.72, {
          fontFace: fonts.heading,
          fontSize: 25,
          bold: true,
          color: colors.text,
        });
        if (body) {
          addText(slide, body, content.x, content.y + 1.04, 8.9, 0.5, {
            fontSize: 8.7,
            color: colors.muted,
          });
        }
      };
      const addMetricPill = (
        slide: ReturnType<typeof presentation.addSlide>,
        label: string,
        value: string,
        x: number,
        y: number,
        w: number,
        h: number,
      ) => {
        slide.addShape(shapeType.roundRect, {
          x,
          y,
          w,
          h,
          rectRadius: 0.12,
          fill: { color: colors.pill, transparency: 12 },
          line: { color: colors.accent, transparency: 35, width: 0.7 },
        });
        addText(slide, label.toUpperCase(), x + 0.16, y + 0.12, w - 0.32, 0.18, {
          fontFace: fonts.label,
          fontSize: 5.6,
          bold: true,
          color: colors.muted,
          align: "center",
        });
        addText(slide, value, x + 0.16, y + 0.33, w - 0.32, h - 0.38, {
          fontFace: fonts.heading,
          fontSize: 15.5,
          bold: true,
          color: colors.text,
          align: "center",
        });
      };
      const addMetricGrid = (
        slide: ReturnType<typeof presentation.addSlide>,
        pills: { label: string; value: string }[],
        startY = 2.05,
      ) => {
        pills.slice(0, 6).forEach((pill, index) => {
          const column = index % 4;
          const row = Math.floor(index / 4);
          addMetricPill(slide, pill.label, pill.value, content.x + column * 2.95, startY + row * 0.92, 2.52, 0.68);
        });
      };
      const addMetaStrip = (
        slide: ReturnType<typeof presentation.addSlide>,
        labels: string[],
        y: number,
      ) => {
        labels.forEach((label, index) => {
          addText(slide, label.toUpperCase(), content.x + index * 1.88, y, 1.56, 0.18, {
            fontFace: fonts.label,
            fontSize: 6.2,
            bold: true,
            color: colors.accent,
            align: "center",
          });
        });
      };
      const chunk = <T,>(items: T[], size: number) =>
        Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, index * size + size));

      const cover = presentation.addSlide();
      addBackground(cover);
      addText(cover, getAgencyName(report).toUpperCase(), content.x, content.y + 0.2, 4.9, 0.24, {
        fontFace: fonts.label,
        fontSize: 8.5,
        bold: true,
        color: colors.accent,
        charSpace: 1.5,
      });
      addText(
        cover,
        getReportTemplate(report) ? "Tema aplicado desde plantilla" : "Tema Vision Nocturna",
        content.x,
        content.y + 0.52,
        4.6,
        0.26,
        {
          fontFace: fonts.body,
          fontSize: 10,
          bold: true,
          color: colors.text,
        },
      );
      addText(cover, report.objective_label, content.x, 2.0, 4.8, 0.3, {
        fontFace: fonts.label,
        fontSize: 9.2,
        bold: true,
        color: colors.accent,
        charSpace: 1.5,
      });
      addText(cover, getReportTitle(report), content.x, 2.38, 7.25, 1.35, {
        fontFace: fonts.heading,
        fontSize: 38,
        bold: true,
        color: colors.text,
      });
      addText(cover, `${report.period_start} / ${report.period_end} / Moneda ${formatCurrencyCode(report.currency)}`, content.x, 4.04, 6.4, 0.28, {
        fontSize: 11.2,
        color: colors.muted,
      });
      cover.addShape(shapeType.ellipse, {
        x: 10.55,
        y: 2.86,
        w: 1.95,
        h: 1.95,
        fill: { color: colors.accentSecondary, transparency: 0 },
        line: { color: colors.accent, transparency: 0, width: 0.8 },
      });
      cover.addShape(shapeType.ellipse, {
        x: 10.55,
        y: 2.86,
        w: 1.95,
        h: 1.95,
        fill: { color: colors.accent, transparency: 36 },
        line: { color: colors.accent, transparency: 100 },
      });
      addText(cover, formatCompactNumber(reportMetrics.reach), 10.78, 3.43, 1.5, 0.36, {
        fontFace: fonts.heading,
        fontSize: 21.5,
        bold: true,
        align: "center",
      });
      addText(cover, "Alcance general", 10.82, 3.85, 1.42, 0.2, {
        fontFace: fonts.label,
        fontSize: 7.0,
        bold: true,
        color: colors.text,
        transparency: 8,
        align: "center",
      });

      campaignGroups.forEach((campaign) => {
        const summary = presentation.addSlide();
        addBackground(summary);
        addHeader(
          summary,
          campaign.objectiveLabel,
          campaign.campaignName,
          `Objetivo principal: ${campaign.metrics.result_label || campaign.objectiveLabel}. Este bloque consolida la campana y luego desglosa sus conjuntos de anuncios y anuncios.`,
        );
        addMetaStrip(
          summary,
          [
            `${campaign.sections.length} conjuntos`,
            `${campaign.sections.reduce((total, section) => total + section.ads.length, 0)} anuncios`,
            `Moneda ${formatCurrencyCode(campaign.currency)}`,
          ],
          2.48,
        );
        addMetricGrid(
          summary,
          getFocusedMetricPills(campaign.metrics, campaign.currency, campaign.objectiveType, campaign.messageDestinations),
          3.18,
        );

        campaign.sections.forEach((section) => {
          const sectionMetricsSlide = presentation.addSlide();
          addBackground(sectionMetricsSlide);
          addHeader(
            sectionMetricsSlide,
            `Conjunto de anuncios / ${section.objective_label}`,
            section.adset_name ?? section.campaign_name,
            buildAdsetContextText(section),
          );
          addMetricGrid(sectionMetricsSlide, getCampaignMetricPills(section, report.currency), 3.0);
          if (section.message_destinations.length) {
            addText(
              sectionMetricsSlide,
              section.message_destinations.map((destination) => formatDestinationLabel(destination)).join(" / "),
              content.x,
              5.28,
              8,
              0.3,
              { fontFace: fonts.label, fontSize: 9, bold: true, color: colors.muted },
            );
          }

          const adChunks = chunk(section.ads, 6);
          if (!adChunks.length) {
            adChunks.push([]);
          }

          adChunks.forEach((ads, pageIndex) => {
            const adsSlide = presentation.addSlide();
            addBackground(adsSlide);
            addHeader(
              adsSlide,
              pageIndex > 0 ? `Anuncios / pagina ${pageIndex + 1}` : "Anuncios principales",
              section.adset_name ?? section.campaign_name,
              `Campaña: ${section.campaign_name}. Cada tarjeta muestra las métricas principales del anuncio.`,
            );
            ads.forEach((ad, index) => {
              const column = index % 3;
              const row = Math.floor(index / 3);
              const x = content.x + column * 3.92;
              const y = 2.3 + row * 2.04;
              adsSlide.addShape(shapeType.roundRect, {
                x,
                y,
                w: 3.42,
                h: 1.78,
                rectRadius: 0.08,
                fill: { color: colors.card, transparency: 8 },
                line: { color: colors.accent, transparency: 55, width: 0.6 },
              });
              adsSlide.addShape(shapeType.roundRect, {
                x: x + 0.12,
                y: y + 0.13,
                w: 0.92,
                h: 0.98,
                rectRadius: 0.04,
                fill: { color: colors.cardSoft, transparency: 4 },
                line: { color: colors.accent, transparency: 65, width: 0.5 },
              });
              adsSlide.addShape(shapeType.ellipse, {
                x: x + 0.22,
                y: y + 0.2,
                w: 0.55,
                h: 0.42,
                fill: { color: colors.accent, transparency: 84 },
                line: { color: colors.accent, transparency: 100 },
              });
              addText(adsSlide, ad.ad_name, x + 1.16, y + 0.12, 2.1, 0.34, {
                fontFace: fonts.heading,
                fontSize: 8.6,
                bold: true,
              });
              addText(adsSlide, (ad.adset_name ?? ad.campaign_name).toUpperCase(), x + 1.16, y + 0.5, 2.08, 0.2, {
                fontFace: fonts.label,
                fontSize: 4.8,
                bold: true,
                color: colors.muted,
              });
              getAdMetricPills(ad).slice(0, 3).forEach((pill, pillIndex) => {
                const pillX = x + 1.16 + pillIndex * 0.7;
                adsSlide.addShape(shapeType.roundRect, {
                  x: pillX,
                  y: y + 0.88,
                  w: 0.62,
                  h: 0.58,
                  rectRadius: 0.03,
                  fill: { color: colors.pill, transparency: 8 },
                  line: { color: colors.pill, transparency: 100 },
                });
                addText(adsSlide, pill.label.toUpperCase(), pillX + 0.04, y + 0.93, 0.54, 0.13, {
                  fontFace: fonts.label,
                  fontSize: 3.8,
                  bold: true,
                  color: colors.muted,
                });
                addText(adsSlide, pill.value, pillX + 0.04, y + 1.13, 0.54, 0.18, {
                  fontFace: fonts.heading,
                  fontSize: 6.1,
                  bold: true,
                });
              });
            });
          });
        });
      });

      const closing = presentation.addSlide();
      addBackground(closing);
      addHeader(closing, "Lectura estrategica", "Hallazgos y siguientes acciones");
      addText(closing, "Hallazgos", content.x, 1.92, 4.6, 0.34, {
        fontFace: fonts.heading,
        fontSize: 18,
        bold: true,
      });
      closing.addShape(shapeType.roundRect, {
        x: content.x,
        y: 2.36,
        w: 5.35,
        h: 3.55,
        rectRadius: 0.08,
        fill: { color: colors.card, transparency: 8 },
        line: { color: colors.accent, transparency: 60, width: 0.6 },
      });
      addText(closing, report.insights.map((item) => `- ${item}`).join("\n"), content.x + 0.24, 2.62, 4.86, 2.95, {
        fontSize: 9.4,
        color: colors.muted,
      });
      addText(closing, "Recomendaciones", 6.88, 1.92, 4.6, 0.34, {
        fontFace: fonts.heading,
        fontSize: 18,
        bold: true,
      });
      closing.addShape(shapeType.roundRect, {
        x: 6.88,
        y: 2.36,
        w: 5.35,
        h: 3.55,
        rectRadius: 0.08,
        fill: { color: colors.card, transparency: 8 },
        line: { color: colors.accent, transparency: 60, width: 0.6 },
      });
      addText(closing, report.recommendations.map((item) => `- ${item}`).join("\n"), 7.12, 2.62, 4.86, 2.95, {
        fontSize: 9.4,
        color: colors.muted,
      });

      const filename = [
        "reporte-meta-ads-editable",
        safeFilePart(report.client_name) || String(report.id),
        report.period_start,
        report.period_end,
      ].join("-");
      await presentation.writeFile({ fileName: `${filename}.pptx` });
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo exportar el reporte editable.";
      setError(message);
    } finally {
      setExportingReportId(null);
      setExportingPptxMode(null);
    }
  };

  const downloadEditableReportPptx = async (report: ManualReportPreviewRecord) => {
    const reportDocument = reportDocumentRef.current;
    const slideElements = reportDocument
      ? Array.from(reportDocument.querySelectorAll<HTMLElement>(".reports-v2__report-slide"))
      : [];

    if (!slideElements.length || !reportDocument) {
      setError("Abre el reporte para exportar sus laminas.");
      return;
    }

    setExportingReportId(report.id);
    setExportingPptxMode("editable");
    setError(null);

    type EditableTextOverlay = {
      text: string;
      left: number;
      top: number;
      width: number;
      height: number;
      fontFamily: string;
      fontSizePx: number;
      color: string;
      bold: boolean;
      italic: boolean;
      align: "left" | "center" | "right";
      opacity: number;
      charSpacePx: number;
    };

    try {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }

      const presentation = new pptxgen();
      presentation.layout = "LAYOUT_WIDE";
      presentation.author = getAgencyName(report);
      presentation.company = getAgencyName(report);
      presentation.subject = `${report.client_name} / ${report.period_start} - ${report.period_end}`;
      presentation.title = getReportTitle(report);

      const slideWidth = 13.333;
      const slideHeight = 7.5;
      const textSelector = "h1, h2, h3, h4, h5, h6, p, span, strong, small";
      const transparentPixel =
        "data:image/svg+xml;charset=utf-8," +
        encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');
      const normalizeText = (value: string) =>
        value
          .replace(/\u00a0/g, " ")
          .replace(/[ \t]+/g, " ")
          .replace(/\n[ \t]+/g, "\n")
          .replace(/[ \t]+\n/g, "\n")
          .trim();
      const getAlign = (value: string): "left" | "center" | "right" => {
        if (value === "center") {
          return "center";
        }
        if (value === "right" || value === "end") {
          return "right";
        }
        return "left";
      };
      const hasTextElementChild = (element: HTMLElement) =>
        Array.from(element.children).some((child) => {
          if (!(child instanceof HTMLElement)) {
            return false;
          }

          const childText = normalizeText(child.innerText || child.textContent || "");
          return Boolean(childText) && (child.matches(textSelector) || Boolean(child.querySelector(textSelector)));
        });
      const collectEditableTexts = (slideElement: HTMLElement): EditableTextOverlay[] => {
        const slideRect = slideElement.getBoundingClientRect();
        return Array.from(slideElement.querySelectorAll<HTMLElement>(textSelector))
          .filter((element) => !hasTextElementChild(element))
          .map((element) => {
            const style = getComputedStyle(element);
            let text = normalizeText(element.innerText || element.textContent || "");

            if (style.textTransform === "uppercase") {
              text = text.toUpperCase();
            }

            const rect = element.getBoundingClientRect();
            const fontWeight = Number.parseInt(style.fontWeight, 10);
            const opacity = Number.parseFloat(style.opacity);

            return {
              text,
              left: rect.left - slideRect.left,
              top: rect.top - slideRect.top,
              width: rect.width,
              height: rect.height,
              fontFamily: pptxFontFace(style.fontFamily, "Aptos"),
              fontSizePx: Number.parseFloat(style.fontSize) || 12,
              color: pptxColor(style.color, "FFFFFF"),
              bold: style.fontWeight === "bold" || style.fontWeight === "bolder" || fontWeight >= 600,
              italic: style.fontStyle === "italic",
              align: getAlign(style.textAlign),
              opacity: Number.isFinite(opacity) ? opacity : 1,
              charSpacePx: Math.max(0, Number.parseFloat(style.letterSpacing) || 0),
            };
          })
          .filter((overlay) => overlay.text && overlay.width > 1 && overlay.height > 1);
      };
      reportDocument.classList.add("is-exporting-report-clean");
      const wideDetailSlides = slideElements.filter((slideElement) =>
        Boolean(slideElement.querySelector(".reports-v2__ad-grid")),
      );
      wideDetailSlides.forEach((slideElement) => {
        slideElement.classList.add("is-exporting-editable-wide-detail");
      });
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });
      const slideData = slideElements.map((slideElement) => ({
        element: slideElement,
        bounds: slideElement.getBoundingClientRect(),
        overlays: collectEditableTexts(slideElement),
      }));

      reportDocument.classList.add("is-exporting-editable-textless");
      const backgroundImages: string[] = [];
      try {
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => resolve());
          });
        });

        for (const item of slideData) {
          backgroundImages.push(
            await toPng(item.element, {
              cacheBust: true,
              pixelRatio: 2,
              imagePlaceholder: transparentPixel,
              backgroundColor: getComputedStyle(item.element).backgroundColor,
            }),
          );
        }
      } finally {
        reportDocument.classList.remove("is-exporting-editable-textless");
        wideDetailSlides.forEach((slideElement) => {
          slideElement.classList.remove("is-exporting-editable-wide-detail");
        });
      }

      slideData.forEach((item, index) => {
        const image = backgroundImages[index];
        const imageRatio = item.bounds.width / item.bounds.height;
        const slideRatio = slideWidth / slideHeight;
        const slide = presentation.addSlide();
        const placement =
          imageRatio > slideRatio
            ? {
                x: 0,
                y: (slideHeight - slideWidth / imageRatio) / 2,
                w: slideWidth,
                h: slideWidth / imageRatio,
              }
            : {
                x: (slideWidth - slideHeight * imageRatio) / 2,
                y: 0,
                w: slideHeight * imageRatio,
                h: slideHeight,
              };
        const scaleX = placement.w / item.bounds.width;
        const scaleY = placement.h / item.bounds.height;

        slide.addImage({
          data: image,
          x: placement.x,
          y: placement.y,
          w: placement.w,
          h: placement.h,
        });

        item.overlays.forEach((overlay) => {
          const overlayText = overlay.text.trim();
          const isMetricValue =
            /\d/.test(overlayText) && /^[\s\d.,%$USDCOPkKmM]+$/.test(overlayText);
          const isVisuallySingleLine = overlay.height <= overlay.fontSizePx * 1.45;
          const shouldKeepSingleLine =
            isVisuallySingleLine && (isMetricValue || overlay.fontSizePx >= 28);
          const rawX = placement.x + overlay.left * scaleX;
          const rawWidth = Math.max(0.08, overlay.width * scaleX + 0.01);
          const widthBoost = shouldKeepSingleLine ? (isMetricValue ? 1.85 : 1.28) : 1.06;
          const textWidth = Math.min(slideWidth, rawWidth * widthBoost + 0.02);
          const textX =
            overlay.align === "center"
              ? Math.max(0, Math.min(slideWidth - textWidth, rawX - (textWidth - rawWidth) / 2))
              : overlay.align === "right"
                ? Math.max(0, rawX - (textWidth - rawWidth))
                : rawX;
          const textOptions = {
            x: textX,
            y: placement.y + overlay.top * scaleY,
            w: textWidth,
            h: Math.max(0.08, overlay.height * scaleY * (shouldKeepSingleLine ? 1.16 : 1.06) + 0.03),
            margin: 0,
            fit: "shrink" as const,
            breakLine: false,
            fontFace: overlay.fontFamily,
            fontSize: Math.max(3, overlay.fontSizePx * 72 * scaleY),
            color: overlay.color,
            bold: overlay.bold,
            italic: overlay.italic,
            align: overlay.align,
            valign: "top" as const,
            transparency: Math.round((1 - Math.min(1, Math.max(0, overlay.opacity))) * 100),
            ...(shouldKeepSingleLine ? { wrap: false } : {}),
          };

          slide.addText(overlay.text, textOptions);
        });
      });

      const filename = [
        "reporte-meta-ads-editable",
        safeFilePart(report.client_name) || String(report.id),
        report.period_start,
        report.period_end,
      ].join("-");
      await presentation.writeFile({ fileName: `${filename}.pptx` });
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo exportar el reporte editable.";
      setError(message);
    } finally {
      reportDocument?.classList.remove("is-exporting-report-clean", "is-exporting-editable-textless");
      reportDocument?.querySelectorAll<HTMLElement>(".is-exporting-editable-wide-detail").forEach((slideElement) => {
        slideElement.classList.remove("is-exporting-editable-wide-detail");
      });
      setExportingReportId(null);
      setExportingPptxMode(null);
    }
  };

  const updateSectionFollowers = (
    report: ManualReportPreviewRecord,
    section: ReportCampaignSectionRecord,
    rawValue: string,
  ) => {
    if (!isProfileVisitOptimizedSection(section)) {
      return;
    }

    const parsedValue = Number(rawValue);
    if (!Number.isFinite(parsedValue)) {
      return;
    }

    const safeValue = Math.max(0, Math.floor(parsedValue));
    setFollowerOverrides((current) => ({
      ...current,
      [getSectionKey(report.id, section)]: safeValue,
    }));
  };

  const getReportTemplate = (report: ManualReportPreviewRecord) =>
    templateAssetsByReport[report.id] ?? null;

  const getReportTheme = (report: ManualReportPreviewRecord) =>
    getReportTemplate(report)?.theme ?? defaultReportTheme;

  const updateAccountTemplate = async (accountId: number, file: File | null) => {
    if (!file) {
      return;
    }

    try {
      const template = await readTemplateAsset(file);
      const existingReportIds = reportResults
        .filter((item) => item.ad_account_id === accountId && item.report)
        .map((item) => item.report?.id)
        .filter((reportId): reportId is number => typeof reportId === "number");
      setTemplateNamesByAccount((current) => ({
        ...current,
        [accountId]: template.theme.name,
      }));
      setTemplateAssetsByAccount((current) => ({
        ...current,
        [accountId]: template,
      }));
      if (existingReportIds.length) {
        setTemplateAssetsByReport((current) => {
          const next = { ...current };
          existingReportIds.forEach((reportId) => {
            next[reportId] = template;
          });
          return next;
        });
      }
      setFeedback(
        existingReportIds.length
          ? `Plantilla ${template.theme.name} cargada y aplicada al reporte generado.`
          : `Plantilla ${template.theme.name} cargada. Sus colores y tipografias se aplicaran al proximo reporte generado para este cliente.`,
      );
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo cargar la plantilla.";
      setError(message);
    }
  };

  const toggleAccount = (accountId: number) => {
    setSelectedAccountIds((current) =>
      current.includes(accountId)
        ? current.filter((value) => value !== accountId)
        : [...current, accountId],
    );
  };

  const startPlatformLogin = async () => {
    setIsStartingLogin(true);
    setError(null);
    setFeedback(null);

    try {
      await auth.handleLogin("/reports");
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo iniciar sesion en la plataforma.";
      setError(message);
    } finally {
      setIsStartingLogin(false);
    }
  };

  const generateReports = async (accountIds: number[]) => {
    if (!selectedConnection) {
      return;
    }

    if (reportDateError) {
      setError(reportDateError);
      return;
    }

    const requestedAccountIds = Array.from(new Set(accountIds));

    if (requestedAccountIds.length === 0) {
      setError("Selecciona al menos un cliente importado para generar el reporte.");
      return;
    }

    setIsGenerating(true);
    setGeneratingAccountIds(requestedAccountIds);
    setError(null);
    setFeedback(null);
    setNeedsReconnect(false);

    try {
      const payload = await requestApi<ManualReportBulkResponseRecord>("/reports/manual/bulk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          client_id: selectedConnection.id,
          since: reportSince,
          until: reportUntil,
          account_ids: requestedAccountIds,
          include_inactive_with_results: includeInactiveWithResults,
          report_type: "monthly_executive",
        }),
      });

      const firstReport = payload.results.find((item) => item.report)?.report ?? null;
      const firstResultError = payload.results.find((item) => item.error)?.error ?? null;
      const generatedTemplates = payload.results.reduce<Record<number, ReportTemplateAsset>>((accumulator, item) => {
        if (item.report && templateAssetsByAccount[item.ad_account_id]) {
          accumulator[item.report.id] = templateAssetsByAccount[item.ad_account_id];
        }
        return accumulator;
      }, {});
      setReportResults(payload.results);
      setOpenReport(firstReport);
      setTemplateAssetsByReport((current) => ({
        ...current,
        ...generatedTemplates,
      }));
      setNeedsReconnect(payload.needs_reconnect);
      if (payload.generated_count > 0) {
        setFeedback(
          `${payload.generated_count} reportes generados. ${payload.failed_count} quedaron pendientes.`,
        );
      } else {
        setFeedback(null);
        setError(firstResultError ?? "No se pudo generar ningun reporte para las cuentas seleccionadas.");
      }
      await loadReports();
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudieron generar los reportes.";
      setError(message);
      setNeedsReconnect(requiresPlatformLogin(message));
    } finally {
      setIsGenerating(false);
      setGeneratingAccountIds([]);
    }
  };

  const openReportTemplate = openReport ? getReportTemplate(openReport) : null;
  const openReportTheme = openReport ? getReportTheme(openReport) : defaultReportTheme;
  const openReportCampaignGroups = openReport ? buildCampaignGroups(openReport, followerOverrides) : [];
  const openReportHierarchicalMetrics = openReport
    ? getReportHierarchicalMetrics(openReport, followerOverrides)
    : emptyMetrics;
  const openReportTemplateSvg =
    openReport && openReportTemplate
      ? buildTemplateSvg(openReportTemplate, openReport, getReportTitle(openReport), getAgencyName(openReport))
      : null;

  useEffect(() => {
    loadGoogleFont(openReportTheme.headingFont);
    loadGoogleFont(openReportTheme.bodyFont);
    loadGoogleFont(openReportTheme.labelFont);
  }, [openReportTheme.headingFont, openReportTheme.bodyFont, openReportTheme.labelFont]);

  return (
    <div className="reports-v2">
      <section className="reports-v2__content">
        <article className="reports-v2__generator-card">
          <div className="reports-v2__section-header">
            <div>
              <span>Generador</span>
              <h3>Reportes por cliente importado</h3>
            </div>
            <button
              type="button"
              className="dashboard-v2__ghost-button"
              onClick={() => {
                void Promise.all([
                  loadConnections(),
                  loadReports(),
                  selectedConnectionId ? loadMetaOverview(selectedConnectionId) : Promise.resolve(),
                ]);
              }}
              disabled={isLoading || isLoadingMeta}
            >
              {isLoading || isLoadingMeta ? "Actualizando..." : "Actualizar"}
            </button>
          </div>

          <div className="reports-v2__generator-grid">
            <label className="reports-v2__field">
              <span>Importado por</span>
              <select
                value={selectedConnectionId ?? ""}
                onChange={(event) => {
                  setSelectedConnectionId(Number(event.target.value));
                  setReportResults([]);
                  setOpenReport(null);
                }}
              >
                {connections.map((connection) => (
                  <option key={connection.id} value={connection.id}>
                    {connectionLabels[connection.id] ?? "Titular no disponible"}
                  </option>
                ))}
              </select>
            </label>
            <label className="reports-v2__field reports-v2__field--date">
              <span>Desde</span>
              <div className="reports-v2__date-control">
                <input
                  ref={reportSinceInputRef}
                  type="date"
                  value={reportSince}
                  aria-invalid={Boolean(reportDateError)}
                  onChange={(event) => {
                    setReportSince(event.target.value);
                    setReportResults([]);
                    setOpenReport(null);
                    setFeedback(null);
                    setError(null);
                  }}
                />
                <button
                  type="button"
                  className="reports-v2__date-picker-button"
                  onClick={() => {
                    openDatePicker(reportSinceInputRef.current);
                  }}
                  aria-label="Abrir calendario desde"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M7 2v3M17 2v3M4 9h16M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" />
                  </svg>
                </button>
              </div>
            </label>
            <label className="reports-v2__field reports-v2__field--date">
              <span>Hasta</span>
              <div className="reports-v2__date-control">
                <input
                  ref={reportUntilInputRef}
                  type="date"
                  value={reportUntil}
                  aria-invalid={Boolean(reportDateError)}
                  onChange={(event) => {
                    setReportUntil(event.target.value);
                    setReportResults([]);
                    setOpenReport(null);
                    setFeedback(null);
                    setError(null);
                  }}
                />
                <button
                  type="button"
                  className="reports-v2__date-picker-button"
                  onClick={() => {
                    openDatePicker(reportUntilInputRef.current);
                  }}
                  aria-label="Abrir calendario hasta"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M7 2v3M17 2v3M4 9h16M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z" />
                  </svg>
                </button>
              </div>
            </label>
          </div>

          {reportDateError ? <div className="reports-v2__date-warning">{reportDateError}</div> : null}

          <label className="reports-v2__checkbox-field">
            <input
              type="checkbox"
              checked={includeInactiveWithResults}
              onChange={(event) => {
                setIncludeInactiveWithResults(event.target.checked);
              }}
            />
            <span>Incluir apagados con resultados en el periodo</span>
          </label>

          <div className="reports-v2__account-panel">
            <div className="reports-v2__account-header">
              <div>
                <strong>Clientes importados desde Meta</strong>
                <span>
                  {isLoadingMeta
                    ? "Cargando clientes..."
                    : `${importedClients.length} disponibles / ${selectedAccountIds.length} seleccionados`}
                </span>
              </div>
              <div className="reports-v2__account-actions">
                <button
                  type="button"
                  className="dashboard-v2__ghost-button"
                  onClick={() => {
                    setSelectedAccountIds(importedClients.map((account) => account.id));
                  }}
                  disabled={!importedClients.length}
                >
                  Todos
                </button>
                <button
                  type="button"
                  className="dashboard-v2__ghost-button"
                  onClick={() => {
                    setSelectedAccountIds([]);
                  }}
                  disabled={!importedClients.length}
                >
                  Limpiar
                </button>
              </div>
            </div>

            <div className="reports-v2__account-list">
              {importedClients.length ? (
                importedClients.map((account) => {
                  const isChecked = selectedAccountIds.includes(account.id);
                  const result = reportResults.find((item) => item.ad_account_id === account.id);
                  const isAccountGenerating = generatingAccountIds.includes(account.id);
                  const hasGeneratedReport = Boolean(result?.report);
                  const isCheckingStoredReport = isLoadingStoredReports && !hasGeneratedReport;
                  return (
                    <article
                      key={account.id}
                      className={`reports-v2__account-item${isChecked ? " is-selected" : ""}${
                        isAccountGenerating ? " is-generating" : ""
                      }`}
                    >
                      <label className="reports-v2__account-check">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {
                            toggleAccount(account.id);
                          }}
                        />
                        <div>
                          <div className="reports-v2__account-name-row">
                            <strong>{account.name}</strong>
                            {isAccountGenerating ? (
                              <span className="reports-v2__account-spinner" aria-label="Generando reporte" />
                            ) : null}
                          </div>
                          <span>
                            {account.currency ?? "N/A"} / {account.meta_account_ref ?? account.meta_account_id}
                          </span>
                          {isAccountGenerating ? (
                            <small className="reports-v2__account-status">Generando reporte...</small>
                          ) : hasGeneratedReport ? (
                            <>
                              <small className="reports-v2__account-status reports-v2__account-status--success">
                                Reporte generado
                              </small>
                              {result?.report ? (
                                <small className="reports-v2__account-status">
                                  {formatGeneratedReportSummary(result.report)}
                                </small>
                              ) : null}
                            </>
                          ) : isCheckingStoredReport ? (
                            <small className="reports-v2__account-status">Buscando reporte guardado...</small>
                          ) : result?.error ? (
                            <small>{result.error}</small>
                          ) : null}
                        </div>
                      </label>
                      <label className="reports-v2__template-upload">
                        <input
                          type="file"
                          accept=".svg,.json"
                          onChange={(event) => {
                            void updateAccountTemplate(account.id, event.target.files?.[0] ?? null);
                          }}
                        />
                        <span>{templateNamesByAccount[account.id] ? "Cambiar plantilla" : "Subir plantilla"}</span>
                        <small>{templateNamesByAccount[account.id] ?? "Vision Nocturna por defecto"}</small>
                      </label>
                      <div className="reports-v2__result-actions">
                        <button
                          type="button"
                          className="dashboard-v2__ghost-button"
                          onClick={() => {
                            void generateReports([account.id]);
                          }}
                          disabled={isGenerating || Boolean(reportDateError)}
                        >
                          {isAccountGenerating ? "Generando..." : "Generar"}
                        </button>
                        <button
                          type="button"
                          className={`dashboard-v2__text-link clients-v2__select-button reports-v2__view-button${
                            hasGeneratedReport ? " is-ready" : ""
                          }`}
                          onClick={() => {
                            if (result?.report) {
                              setOpenReport(result.report);
                            }
                          }}
                          disabled={isAccountGenerating || isLoadingStoredReports || !hasGeneratedReport}
                        >
                          Ver reporte
                        </button>
                      </div>
                    </article>
                  );
                })
              ) : (
                <div className="reports-v2__empty-state">
                  <strong>Sin clientes importados</strong>
                  <span>Conecta Meta desde Clientes y vuelve a esta pantalla.</span>
                </div>
              )}
            </div>
          </div>

          {reconnectIsVisible ? (
            <div className="reports-v2__reconnect-card">
              <div>
                <strong>Tu sesion necesita renovarse</strong>
                <span>
                  Inicia sesion nuevamente en la plataforma de reportes para continuar consultando tus clientes.
                </span>
              </div>
              <button
                type="button"
                className="login-primary-button"
                onClick={() => {
                  void startPlatformLogin();
                }}
                disabled={isStartingLogin}
              >
                {isStartingLogin ? "Redirigiendo..." : "Iniciar sesion"}
              </button>
            </div>
          ) : null}

          {feedback ? <div className="clients-v2__inline-feedback">{feedback}</div> : null}
          {error ? (
            <div className="clients-v2__inline-feedback clients-v2__inline-feedback--error">
              {error}
            </div>
          ) : null}

          <div className="reports-v2__action-buttons">
            <button
              type="button"
              className="login-primary-button"
              onClick={() => {
                void generateReports(selectedAccountIds);
              }}
              disabled={!selectedConnection || isGenerating || isLoadingMeta || Boolean(reportDateError)}
            >
              {isGenerating ? "Generando..." : "Generar seleccionados"}
            </button>
            <button
              type="button"
              className="login-secondary-button"
              onClick={() => {
                void generateReports(importedClients.map((account) => account.id));
              }}
              disabled={!selectedConnection || isGenerating || isLoadingMeta || Boolean(reportDateError) || !importedClients.length}
            >
              Generar todos
            </button>
            <Link className="login-secondary-button" to="/clients">
              Gestionar clientes
            </Link>
          </div>
        </article>
      </section>

      {openReport ? (
        <div className="reports-v2__modal-backdrop" role="presentation">
          <article
            className="reports-v2__modal"
            role="dialog"
            aria-modal="true"
            aria-label={`Reporte de ${openReport.client_name}`}
          >
            <div className="reports-v2__modal-header">
              <div>
                <span>Vista de informe</span>
                <h3>{getReportTitle(openReport)}</h3>
                <small>
                  {openReport.period_start} / {openReport.period_end}
                </small>
              </div>
              <div className="reports-v2__modal-editors">
                <label className="reports-v2__title-editor">
                  <span>Titulo editable</span>
                  <input
                    type="text"
                    value={getReportTitle(openReport)}
                    onChange={(event) => {
                      updateReportTitle(openReport.id, event.target.value);
                    }}
                  />
                </label>
                <label className="reports-v2__title-editor">
                  <span>Agencia</span>
                  <input
                    type="text"
                    value={getAgencyName(openReport)}
                    onChange={(event) => {
                      updateAgencyName(openReport.id, event.target.value);
                    }}
                  />
                </label>
                <div className="reports-v2__theme-indicator">
                  <span>Tema activo</span>
                  <strong>{openReportTheme.name}</strong>
                  <small>{openReportTheme.headingFont} / {openReportTheme.bodyFont}</small>
                </div>
              </div>
              <div className="reports-v2__export-actions">
                <button
                  type="button"
                  className="dashboard-v2__ghost-button reports-v2__pptx-button"
                  onClick={() => {
                    void downloadReportPdf(openReport);
                  }}
                  disabled={exportingReportId === openReport.id}
                >
                  {exportingReportId === openReport.id && exportingPptxMode === "visual"
                    ? "Exportando..."
                    : "Reporte"}
                </button>
                <button
                  type="button"
                  className="dashboard-v2__ghost-button reports-v2__pptx-button reports-v2__pptx-button--primary"
                  onClick={() => {
                    void downloadEditableReportPptx(openReport);
                  }}
                  disabled={exportingReportId === openReport.id}
                >
                  {exportingReportId === openReport.id && exportingPptxMode === "editable"
                    ? "Exportando..."
                    : "Editable"}
                </button>
              </div>
              <button
                type="button"
                className="reports-v2__modal-close"
                onClick={() => {
                  setOpenReport(null);
                }}
                aria-label="Cerrar reporte"
              >
                Cerrar
              </button>
            </div>

            <div
              className={`reports-v2__report-document${
                isRealTalentTemplate(openReportTemplate) ? " is-real-talent-theme" : ""
              }`}
              ref={reportDocumentRef}
              style={getThemeStyle(openReportTheme)}
            >
              <section className="reports-v2__report-slide reports-v2__report-slide--cover">
                <div className="reports-v2__cover-brand">
                  {isRealTalentTemplate(openReportTemplate) ? (
                    <div className="reports-v2__real-talent-logo">
                      <strong>Real Talent.</strong>
                      <small>ESTUDIO CREATIVO</small>
                    </div>
                  ) : (
                    <>
                      <span>{getAgencyName(openReport)}</span>
                      <strong>{openReportTemplateSvg ? "Tema aplicado desde plantilla" : "Tema Vision Nocturna"}</strong>
                    </>
                  )}
                </div>
                <div className="reports-v2__cover-title">
                  <p>{openReport.objective_label}</p>
                  <h2>{getReportTitle(openReport)}</h2>
                  <small>
                    {openReport.period_start} / {openReport.period_end} / Moneda{" "}
                    {formatCurrencyCode(openReport.currency)}
                  </small>
                </div>
                <div className="reports-v2__cover-seal">
                  <span>{formatCompactNumber(openReportHierarchicalMetrics.reach)}</span>
                  <small>Alcance general</small>
                </div>
              </section>

              {openReport.campaign_sections.length ? (
                openReportCampaignGroups.map((campaign) => (
                  <Fragment key={campaign.key}>
                    <section className="reports-v2__report-slide reports-v2__report-slide--campaign-summary">
                      <div className="reports-v2__slide-heading">
                        <span>Resumen de campana</span>
                        <h2>{campaign.campaignName}</h2>
                        <p>
                          Objetivo principal: {campaign.metrics.result_label || campaign.objectiveLabel}. Este bloque
                          consolida la campana y luego desglosa sus conjuntos de anuncios y anuncios.
                        </p>
                        <div className="reports-v2__destination-row">
                          <span>{campaign.sections.length} conjuntos</span>
                          <span>
                            {campaign.sections.reduce((total, section) => total + section.ads.length, 0)} anuncios
                          </span>
                          <span>Moneda {formatCurrencyCode(campaign.currency)}</span>
                        </div>
                      </div>
                      <div className="reports-v2__pdf-pill-grid">
                        {getFocusedMetricPills(
                          campaign.metrics,
                          campaign.currency,
                          campaign.objectiveType,
                          campaign.messageDestinations,
                        ).map((pill) => (
                          <div key={pill.label} className="reports-v2__pdf-pill">
                            <span>{pill.label}</span>
                            <strong>{pill.value}</strong>
                          </div>
                        ))}
                      </div>
                    </section>

                    {campaign.sections.map((section) => (
                      <section
                        key={section.adset_id ?? section.campaign_id ?? section.campaign_name}
                        className="reports-v2__report-slide"
                      >
                        <div className="reports-v2__slide-heading">
                          <span>Conjunto de anuncios / {section.objective_label}</span>
                          <h2>{section.adset_name ?? section.campaign_name}</h2>
                          <p>{buildAdsetContextText(section)}</p>
                          {section.message_destinations.length ? (
                            <div className="reports-v2__destination-row">
                              {section.message_destinations.map((destination) => (
                                <span key={destination}>{formatDestinationLabel(destination)}</span>
                              ))}
                            </div>
                          ) : null}
                          {isProfileVisitOptimizedSection(section) ? (
                            <label className="reports-v2__manual-metric">
                              <span>Seguidores nuevos</span>
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={section.metrics.followers}
                                onChange={(event) => {
                                  updateSectionFollowers(openReport, section, event.target.value);
                                }}
                              />
                            </label>
                          ) : null}
                        </div>
                        <div className="reports-v2__pdf-pill-grid">
                          {getCampaignMetricPills(section, openReport.currency).map((pill) => (
                            <div key={pill.label} className="reports-v2__pdf-pill">
                              <span>{pill.label}</span>
                              <strong>{pill.value}</strong>
                            </div>
                          ))}
                        </div>
                        <div className="reports-v2__ad-grid">
                          {section.ads.slice(0, 6).map((ad) => (
                            <article key={ad.ad_id ?? ad.ad_name} className="reports-v2__ad-card">
                              <div className="reports-v2__ad-visual">
                                {ad.thumbnail_url ? (
                                  <img src={ad.thumbnail_url} alt={ad.ad_name} />
                                ) : (
                                  <div>
                                    <span>Creativo</span>
                                    <strong>{ad.objective_label}</strong>
                                  </div>
                                )}
                              </div>
                              <div className="reports-v2__ad-copy">
                                <strong>{ad.ad_name}</strong>
                                <span>{ad.adset_name ?? ad.campaign_name}</span>
                              </div>
                              <div className="reports-v2__ad-pills">
                                {getAdMetricPills(ad).map((pill) => (
                                  <div key={pill.label}>
                                    <span>{pill.label}</span>
                                    <strong>{pill.value}</strong>
                                  </div>
                                ))}
                              </div>
                            </article>
                          ))}
                        </div>
                      </section>
                    ))}
                  </Fragment>
                ))
              ) : (
                <section className="reports-v2__report-slide">
                  <div className="reports-v2__slide-heading">
                    <span>Detalle de campanas</span>
                    <h2>Meta no devolvio anuncios para este periodo</h2>
                    <p>
                      El resumen general esta disponible, pero no hay desglose por anuncio para construir laminas de
                      creativo.
                    </p>
                  </div>
                </section>
              )}

              <section className="reports-v2__report-slide reports-v2__report-slide--closing">
                <div className="reports-v2__slide-heading">
                  <span>Lectura estrategica</span>
                  <h2>Hallazgos y siguientes acciones</h2>
                </div>
                <div className="reports-v2__insight-columns">
                  <div>
                    <strong>Hallazgos</strong>
                    {openReport.insights.map((insight) => (
                      <p key={insight}>{insight}</p>
                    ))}
                  </div>
                  <div>
                    <strong>Recomendaciones</strong>
                    {openReport.recommendations.map((recommendation) => (
                      <p key={recommendation}>{recommendation}</p>
                    ))}
                  </div>
                </div>
              </section>
            </div>
          </article>
        </div>
      ) : null}
    </div>
  );
}
