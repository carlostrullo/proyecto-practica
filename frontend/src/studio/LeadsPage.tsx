import { useEffect, useMemo, useState } from "react";

import type { AuthActions } from "./types";


type LeadScoreRecord = {
  id: number;
  score: number;
  category: string;
  confidence: number;
  summary: string | null;
  reasons: string[];
  objections: string[];
  next_best_action: string | null;
  created_at: string;
};

type LeadFeedbackRecord = {
  id: number;
  classification_feedback: string | null;
  appointment_feedback: string | null;
  corrected_category: string | null;
  note: string | null;
  created_at: string;
};

type LeadConversationRecord = {
  id: number;
  external_conversation_id: string | null;
  channel: string | null;
  status: string | null;
  unread_count: number;
  last_message_body: string | null;
  conversation_url: string | null;
  last_message_at: string | null;
};

type LeadMessageRecord = {
  id: number;
  external_message_id: string | null;
  direction: string;
  message_type: string | null;
  sender_type: string | null;
  body: string | null;
  sent_at: string | null;
  created_at: string;
};

type LeadContactRecord = {
  id: number;
  client_id: number;
  provider: string;
  location_id: string | null;
  external_contact_id: string | null;
  full_name: string | null;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  source: string | null;
  status: string;
  tags: string[];
  assigned_to: string | null;
  contact_url: string | null;
  last_message_at: string | null;
  created_at: string;
  updated_at: string;
  latest_conversation: LeadConversationRecord | null;
  latest_score: LeadScoreRecord | null;
  latest_message: LeadMessageRecord | null;
  latest_feedback: LeadFeedbackRecord | null;
};

type LeadContactDetailRecord = LeadContactRecord & {
  conversations: LeadConversationRecord[];
  messages: LeadMessageRecord[];
  scores: LeadScoreRecord[];
  latest_feedback: LeadFeedbackRecord | null;
  feedbacks: LeadFeedbackRecord[];
};

type LeadSyncSampleResponse = {
  client_id: number;
  location_id: string | null;
  imported_count: number;
  failed_count: number;
  auto_scored_count: number;
  auto_score_failed_count: number;
  errors: string[];
};

type LeadBulkSyncJobRecord = {
  job_id: string;
  client_id: number;
  location_id: string | null;
  status: "queued" | "running" | "completed" | "failed" | string;
  total_available: number | null;
  imported_conversations: number;
  imported_messages: number;
  scored_count: number;
  failed_count: number;
  current_batch: number;
  errors: string[];
  started_at: string;
  finished_at: string | null;
};

type LeadScoreBatchResponse = {
  client_id: number;
  location_id: string | null;
  scored_count: number;
  failed_count: number;
  errors: string[];
};

type LeadReviewSummary = {
  total: number;
  scored: number;
  no_score: number;
  reviewed: number;
  pending_review: number;
  agreed: number;
  corrected: number;
  appointment_false_positive: number;
  appointment_missed: number;
  categories: Record<string, number>;
  corrected_categories: Record<string, number>;
};

type LeadSourceRecord = {
  id: string;
  provider: string;
  client_id: number;
  location_id: string | null;
  display_name: string;
  can_sync: boolean;
  synced: boolean;
  leads_count: number;
  last_synced_at: string | null;
  status: string;
};

const LEADS_PAGE_SIZE = 20;
const REVIEW_CATEGORIES = ["agendado", "caliente", "tibio", "frio", "no_calificado"];
const REVIEW_FILTERS = [
  { value: "all", label: "Todos" },
  { value: "pending_review", label: "Sin revisar" },
  { value: "reviewed", label: "Revisados" },
  { value: "corrected", label: "Corregidos" },
  { value: "appointment_false_positive", label: "Falsos agendados" },
  { value: "appointment_missed", label: "Agendados no detectados" },
  { value: "no_score", label: "Sin score" },
];


function formatLeadDate(value: string | null) {
  if (!value) {
    return "Sin actividad";
  }

  return new Intl.DateTimeFormat("es-CO", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatMessageDate(value: string | null) {
  if (!value) {
    return "Sin fecha";
  }

  return new Intl.DateTimeFormat("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatLeadName(lead: LeadContactRecord) {
  return (
    lead.full_name ||
    [lead.first_name, lead.last_name].filter(Boolean).join(" ") ||
    lead.phone ||
    lead.email ||
    "Lead sin nombre"
  );
}

function formatCategory(value: string | null | undefined) {
  if (!value) {
    return "Sin score";
  }
  return value.replace(/_/g, " ");
}

function formatTagLabel(value: string) {
  return value.replace(/[\[\]]/g, "").trim();
}

function getCategoryClass(value: string | null | undefined) {
  switch (value) {
    case "agendado":
      return "is-appointment";
    case "caliente":
      return "is-hot";
    case "tibio":
      return "is-warm";
    case "frio":
      return "is-cold";
    case "no_calificado":
      return "is-muted";
    default:
      return "is-empty";
  }
}

function getLeadReviewState(lead: LeadContactRecord) {
  const feedback = lead.latest_feedback;
  if (!feedback) {
    return { label: "Sin ajuste", className: "is-pending" };
  }
  if (feedback.corrected_category && feedback.corrected_category !== lead.latest_score?.category) {
    return { label: `Corregido a ${formatCategory(feedback.corrected_category)}`, className: "is-corrected" };
  }
  if (feedback.classification_feedback === "incorrect") {
    return { label: "Marcado incorrecto", className: "is-corrected" };
  }
  if (feedback.classification_feedback === "correct" || feedback.corrected_category) {
    return { label: "Validado", className: "is-reviewed" };
  }
  return { label: "Ajuste guardado", className: "is-reviewed" };
}

function formatAccuracy(summary: LeadReviewSummary | null) {
  if (!summary || summary.reviewed === 0) {
    return "--";
  }
  return `${Math.round((summary.agreed / summary.reviewed) * 100)}%`;
}

function formatImportProgress(job: LeadBulkSyncJobRecord | null) {
  if (!job) {
    return null;
  }
  const total = job.total_available ? ` de ${job.total_available}` : "";
  const base = `${job.imported_conversations}${total} conversaciones, ${job.imported_messages} mensajes`;
  if (job.status === "completed") {
    return `Importacion completa: ${base}, ${job.scored_count} leads puntuados.`;
  }
  if (job.status === "failed") {
    return `Importacion detenida: ${base}.`;
  }
  return `Importando en segundo plano: ${base}.`;
}

function parseDownloadFilename(header: string | null, fallback: string) {
  if (!header) {
    return fallback;
  }
  const utfMatch = header.match(/filename\*=UTF-8''([^;]+)/i);
  if (utfMatch?.[1]) {
    return decodeURIComponent(utfMatch[1].replace(/"/g, ""));
  }
  const match = header.match(/filename="?([^";]+)"?/i);
  return match?.[1] ?? fallback;
}


export function LeadsPage({ auth }: { auth: AuthActions }) {
  const [sources, setSources] = useState<LeadSourceRecord[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);
  const [leads, setLeads] = useState<LeadContactRecord[]>([]);
  const [reviewSummary, setReviewSummary] = useState<LeadReviewSummary | null>(null);
  const [reviewFilter, setReviewFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [hasMoreLeads, setHasMoreLeads] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isScoring, setIsScoring] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [importJob, setImportJob] = useState<LeadBulkSyncJobRecord | null>(null);
  const [isStartingImport, setIsStartingImport] = useState(false);
  const [scoringLeadId, setScoringLeadId] = useState<number | null>(null);
  const [selectedLeadDetail, setSelectedLeadDetail] = useState<LeadContactDetailRecord | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [isSavingFeedback, setIsSavingFeedback] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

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

  const requestBlob = async (path: string): Promise<{ blob: Blob; filename: string }> => {
    const runRequest = async (minValidity: number) => {
      const token = await auth.getAccessToken(minValidity);
      if (!token) {
        throw new Error("No se pudo validar la sesion.");
      }

      return fetch(`${auth.apiBaseUrl}${path}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
    };

    let response = await runRequest(300);
    if (response.status === 401) {
      response = await runRequest(-1);
    }

    if (!response.ok) {
      const raw = await response.text();
      let detail = raw;
      try {
        const payload = JSON.parse(raw) as { detail?: string };
        detail = payload.detail ?? raw;
      } catch {
        detail = raw;
      }
      throw new Error(detail || "No se pudo completar la descarga.");
    }

    return {
      blob: await response.blob(),
      filename: parseDownloadFilename(
        response.headers.get("Content-Disposition"),
        "conversaciones-ghl.zip",
      ),
    };
  };

  const loadSources = async () => {
    const payload = await requestApi<LeadSourceRecord[]>("/leads/sources");
    setSources(payload);
    setSelectedSourceId((current) => {
      if (current && payload.some((source) => source.id === current)) {
        return current;
      }
      return payload[0]?.id ?? null;
    });
  };

  const loadReviewSummary = async (source?: LeadSourceRecord | null) => {
    const params = new URLSearchParams();
    if (source) {
      params.set("client_id", String(source.client_id));
      if (source.location_id) {
        params.set("location_id", source.location_id);
      }
    }
    const query = params.toString() ? `?${params.toString()}` : "";
    const payload = await requestApi<LeadReviewSummary>(`/leads/review-summary${query}`);
    setReviewSummary(payload);
  };

  const loadLeads = async (
    source?: LeadSourceRecord | null,
    options?: { append?: boolean; offset?: number },
  ) => {
    const append = options?.append ?? false;
    const offset = options?.offset ?? 0;
    const params = new URLSearchParams({
      limit: String(LEADS_PAGE_SIZE),
      offset: String(offset),
    });
    if (reviewFilter !== "all") {
      params.set("review_filter", reviewFilter);
    }
    if (categoryFilter !== "all") {
      params.set("category_filter", categoryFilter);
    }
    if (source) {
      params.set("client_id", String(source.client_id));
      if (source.location_id) {
        params.set("location_id", source.location_id);
      }
    }
    const query = `?${params.toString()}`;
    const payload = await requestApi<LeadContactRecord[]>(`/leads${query}`);
    setLeads((current) => (append ? [...current, ...payload] : payload));
    setHasMoreLeads(payload.length === LEADS_PAGE_SIZE);
  };

  const loadInitialData = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const payload = await requestApi<LeadSourceRecord[]>("/leads/sources");
      setSources(payload);
      const nextSource =
        payload.find((source) => source.id === selectedSourceId) ?? payload[0] ?? null;
      setSelectedSourceId(nextSource?.id ?? null);
      await loadReviewSummary(nextSource);
      await loadLeads(nextSource, { offset: 0 });
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo cargar la precalificacion.";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadInitialData();
  }, []);

  useEffect(() => {
    if (!isLoading) {
      const nextSource = sources.find((source) => source.id === selectedSourceId) ?? null;
      Promise.all([loadReviewSummary(nextSource), loadLeads(nextSource, { offset: 0 })]).catch((requestError) => {
        const message =
          requestError instanceof Error
            ? requestError.message
            : "No se pudieron actualizar los leads.";
        setError(message);
      });
    }
  }, [selectedSourceId, reviewFilter, categoryFilter]);

  const selectedSource = sources.find((source) => source.id === selectedSourceId) ?? null;
  const isImportingConversations =
    isStartingImport || importJob?.status === "queued" || importJob?.status === "running";
  const metrics = useMemo(() => {
    const scored = leads.filter((lead) => lead.latest_score);
    const appointments = scored.filter((lead) => lead.latest_score?.category === "agendado");
    const withPhone = leads.filter((lead) => lead.phone);
    return {
      total: leads.length,
      scored: scored.length,
      appointments: appointments.length,
      withPhone: withPhone.length,
    };
  }, [leads]);

  useEffect(() => {
    if (!importJob || (importJob.status !== "queued" && importJob.status !== "running")) {
      return undefined;
    }

    const timer = window.setInterval(() => {
      requestApi<LeadBulkSyncJobRecord>(`/leads/ghl/import/${importJob.job_id}`)
        .then(async (payload) => {
          setImportJob(payload);
          const progress = formatImportProgress(payload);
          if (progress) {
            setFeedback(progress);
          }
          if (payload.status === "completed") {
            const source = sources.find((item) => item.id === selectedSourceId) ?? selectedSource;
            await loadSources();
            await loadReviewSummary(source);
            await loadLeads(source, { offset: 0 });
          }
          if (payload.status === "failed") {
            setError(payload.errors[0] ?? "La importacion de conversaciones se detuvo.");
          }
        })
        .catch((requestError) => {
          const message =
            requestError instanceof Error
              ? requestError.message
              : "No se pudo consultar el avance de la importacion.";
          setError(message);
        });
    }, 3000);

    return () => {
      window.clearInterval(timer);
    };
  }, [importJob?.job_id, importJob?.status, selectedSourceId]);

  const handleSyncSample = async () => {
    if (isImportingConversations) {
      setError("Espera a que termine la importacion de conversaciones.");
      return;
    }
    if (!selectedSource) {
      setError("Selecciona una subcuenta antes de sincronizar.");
      return;
    }
    if (!selectedSource.can_sync) {
      setError("Esta subcuenta esta en solo lectura y no tiene credenciales de sincronizacion.");
      return;
    }

    setIsSyncing(true);
    setError(null);
    setFeedback(null);

    try {
      const payload = await requestApi<LeadSyncSampleResponse>(
        `/leads/ghl/sync-sample?client_id=${selectedSource.client_id}&location_id=${encodeURIComponent(
          selectedSource.location_id ?? "",
        )}&limit=10`,
        { method: "POST" },
      );
      setFeedback(
        `Sincronizacion dry_run lista: ${payload.imported_count} conversaciones importadas, ${payload.auto_scored_count} leads etiquetados automaticamente${
          payload.failed_count ? `, ${payload.failed_count} con error` : ""
        }${
          payload.auto_score_failed_count ? `, ${payload.auto_score_failed_count} sin etiqueta` : ""
        }.`,
      );
      await loadSources();
      await loadReviewSummary(selectedSource);
      await loadLeads(selectedSource, { offset: 0 });
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo sincronizar Grow Level.";
      setError(message);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleScoreBatch = async () => {
    if (isImportingConversations) {
      setError("Espera a que termine la importacion de conversaciones.");
      return;
    }
    if (!selectedSource) {
      setError("Selecciona una subcuenta antes de puntuar leads.");
      return;
    }

    setIsScoring(true);
    setError(null);
    setFeedback(null);

    try {
      const payload = await requestApi<LeadScoreBatchResponse>(
        `/leads/score-batch?client_id=${selectedSource.client_id}&location_id=${encodeURIComponent(
          selectedSource.location_id ?? "",
        )}&limit=75`,
        { method: "POST" },
      );
      setFeedback(
        `Scoring dry_run listo: ${payload.scored_count} leads puntuados${
          payload.failed_count ? `, ${payload.failed_count} con error` : ""
        }.`,
      );
      await loadReviewSummary(selectedSource);
      await loadLeads(selectedSource, { offset: 0 });
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo calcular el scoring.";
      setError(message);
    } finally {
      setIsScoring(false);
    }
  };

  const handleImportConversations = async () => {
    if (isImportingConversations) {
      return;
    }
    if (!selectedSource) {
      setError("Selecciona una subcuenta antes de traer conversaciones.");
      return;
    }
    if (!selectedSource.can_sync) {
      setError("Esta subcuenta no tiene credenciales para traer conversaciones.");
      return;
    }

    setIsStartingImport(true);
    setError(null);
    setFeedback(null);

    try {
      const params = new URLSearchParams({
        client_id: String(selectedSource.client_id),
        max_conversations: "20000",
      });
      if (selectedSource.location_id) {
        params.set("location_id", selectedSource.location_id);
      }
      const payload = await requestApi<LeadBulkSyncJobRecord>(
        `/leads/ghl/import?${params.toString()}`,
        { method: "POST" },
      );
      setImportJob(payload);
      setFeedback(formatImportProgress(payload) ?? "Importacion iniciada en segundo plano.");
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo iniciar la importacion de conversaciones.";
      setError(message);
    } finally {
      setIsStartingImport(false);
    }
  };

  const handleExportStoredConversations = async () => {
    if (isImportingConversations) {
      setError("Espera a que termine la importacion antes de exportar.");
      return;
    }
    if (!selectedSource) {
      setError("Selecciona una subcuenta antes de exportar conversaciones.");
      return;
    }
    if (selectedSource.leads_count === 0 && leads.length === 0) {
      setError("Primero trae conversaciones a la base de datos para poder exportarlas.");
      return;
    }

    setIsExporting(true);
    setError(null);
    setFeedback(null);

    try {
      const params = new URLSearchParams({
        client_id: String(selectedSource.client_id),
      });
      if (selectedSource.location_id) {
        params.set("location_id", selectedSource.location_id);
      }
      const { blob, filename } = await requestBlob(`/leads/ghl/export-stored?${params.toString()}`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setFeedback(`Exportacion lista: ${filename}.`);
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo exportar conversaciones.";
      setError(message);
    } finally {
      setIsExporting(false);
    }
  };

  const handleScoreLead = async (lead: LeadContactRecord) => {
    if (isImportingConversations) {
      setError("Espera a que termine la importacion de conversaciones.");
      return;
    }
    setScoringLeadId(lead.id);
    setError(null);
    setFeedback(null);

    try {
      const payload = await requestApi<LeadContactRecord>(`/leads/${lead.id}/score`, {
        method: "POST",
      });
      setLeads((current) => current.map((item) => (item.id === payload.id ? payload : item)));
      await loadReviewSummary(selectedSource);
      await loadLeads(selectedSource, { offset: 0 });
      setFeedback(`Lead puntuado en dry_run: ${formatLeadName(payload)}.`);
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo puntuar el lead.";
      setError(message);
    } finally {
      setScoringLeadId(null);
    }
  };

  const handleLoadMoreLeads = async () => {
    if (isImportingConversations) {
      return;
    }
    if (!selectedSource) {
      return;
    }

    setIsLoadingMore(true);
    setError(null);

    try {
      await loadLeads(selectedSource, { append: true, offset: leads.length });
    } catch (requestError) {
      const message =
        requestError instanceof Error ? requestError.message : "No se pudieron cargar mas leads.";
      setError(message);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleOpenLeadDetail = async (lead: LeadContactRecord) => {
    if (isImportingConversations) {
      setError("Espera a que termine la importacion de conversaciones.");
      return;
    }
    setIsLoadingDetail(true);
    setError(null);

    try {
      const payload = await requestApi<LeadContactDetailRecord>(`/leads/${lead.id}`);
      setSelectedLeadDetail(payload);
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo cargar el hilo del lead.";
      setError(message);
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const handleSaveLeadFeedback = async (updates: {
    classification_feedback?: string;
    appointment_feedback?: string;
    corrected_category?: string;
  }) => {
    if (isImportingConversations) {
      setError("Espera a que termine la importacion de conversaciones.");
      return;
    }
    if (!selectedLeadDetail) {
      return;
    }

    const previousFeedback = selectedLeadDetail.latest_feedback;
    const payload = {
      classification_feedback:
        updates.classification_feedback ?? previousFeedback?.classification_feedback ?? null,
      appointment_feedback:
        updates.appointment_feedback ?? previousFeedback?.appointment_feedback ?? null,
      corrected_category:
        updates.corrected_category ?? previousFeedback?.corrected_category ?? null,
    };

    setIsSavingFeedback(true);
    setError(null);
    setFeedback(null);

    try {
      const nextDetail = await requestApi<LeadContactDetailRecord>(
        `/leads/${selectedLeadDetail.id}/feedback`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        },
      );
      setSelectedLeadDetail(nextDetail);
      setLeads((current) => current.map((lead) => (lead.id === nextDetail.id ? nextDetail : lead)));
      await loadReviewSummary(selectedSource);
      await loadLeads(selectedSource, { offset: 0 });
      setFeedback(`Feedback guardado para ${formatLeadName(nextDetail)}.`);
    } catch (requestError) {
      const message =
        requestError instanceof Error ? requestError.message : "No se pudo guardar el feedback.";
      setError(message);
    } finally {
      setIsSavingFeedback(false);
    }
  };

  return (
    <div className="leads-v2">
      <section className="leads-v2__metrics">
        <article className="leads-v2__metric-card">
          <span>Leads capturados</span>
          <strong>{reviewSummary?.total ?? metrics.total}</strong>
          <small>contactos normalizados desde Grow Level</small>
        </article>
        <article className="leads-v2__metric-card">
          <span>Con telefono</span>
          <strong>{metrics.withPhone}</strong>
          <small>listos para trazabilidad comercial</small>
        </article>
        <article className="leads-v2__metric-card">
          <span>Con score</span>
          <strong>{reviewSummary?.scored ?? metrics.scored}</strong>
          <small>reglas v1 calculadas en dry_run</small>
        </article>
        <article className="leads-v2__metric-card">
          <span>Agendados</span>
          <strong>{reviewSummary?.categories.agendado ?? metrics.appointments}</strong>
          <small>conversiones para estudiar patrones</small>
        </article>
      </section>

      <section className="leads-v2__workspace">
        <article className="leads-v2__panel leads-v2__panel--control">
          <div className="leads-v2__section-header">
            <div>
              <span>Precalificacion</span>
              <h3>Intake Grow Level</h3>
            </div>
            <button
              type="button"
              className="dashboard-v2__ghost-button"
              onClick={() => {
                void loadInitialData();
              }}
              disabled={isLoading || isSyncing || isScoring || isExporting || isImportingConversations}
            >
              {isLoading ? "Actualizando..." : "Actualizar"}
            </button>
          </div>

          <div className="leads-v2__control-grid">
            <label className="leads-v2__field">
              <span>Subcuenta piloto</span>
              <select
                value={selectedSourceId ?? ""}
                disabled={isImportingConversations}
                onChange={(event) => {
                  setFeedback(null);
                  setSelectedSourceId(event.target.value);
                }}
              >
                {sources.map((source) => (
                  <option key={source.id} value={source.id}>
                    {source.display_name}
                  </option>
                ))}
              </select>
            </label>

            <div className="leads-v2__sync-box">
              <span>Modo seguro</span>
              <strong>dry_run activo + scoring automatico</strong>
              <p>
                Este bloque lee conversaciones, las guarda y etiqueta leads automaticamente.
                No responde leads, no envia WhatsApps y no modifica Grow Level.
              </p>
            </div>
          </div>

          <div className="leads-v2__actions">
            <button
              type="button"
              className="login-primary-button"
              onClick={() => {
                void handleSyncSample();
              }}
              disabled={!selectedSource?.can_sync || isSyncing || isScoring || isExporting || isImportingConversations}
            >
              {isSyncing ? "Sincronizando..." : "Sincronizar y calificar GHL"}
            </button>
            <button
              type="button"
              className="dashboard-v2__ghost-button"
              onClick={() => {
                void handleScoreBatch();
              }}
              disabled={
                !selectedSource ||
                isSyncing ||
                isScoring ||
                isExporting ||
                isImportingConversations ||
                leads.length === 0
              }
            >
              {isScoring ? "Recalculando..." : "Recalcular scoring"}
            </button>
            <button
              type="button"
              className="dashboard-v2__ghost-button"
              onClick={() => {
                void handleImportConversations();
              }}
              disabled={!selectedSource?.can_sync || isSyncing || isScoring || isExporting || isImportingConversations}
            >
              {isImportingConversations ? "Trayendo..." : "Traer conversaciones"}
            </button>
            <button
              type="button"
              className="dashboard-v2__ghost-button"
              onClick={() => {
                void handleExportStoredConversations();
              }}
              disabled={
                !selectedSource ||
                isSyncing ||
                isScoring ||
                isExporting ||
                isImportingConversations ||
                (selectedSource.leads_count === 0 && leads.length === 0)
              }
            >
              {isExporting ? "Exportando..." : "Exportar conversaciones"}
            </button>
            <span>
              {selectedSource
                ? `${selectedSource.synced ? "Sincronizada" : "Lista para sincronizar"}: ${
                    selectedSource.display_name
                  }`
                : "No hay subcuentas sincronizadas o sincronizables."}
            </span>
          </div>

          {feedback ? <div className="clients-v2__inline-feedback">{feedback}</div> : null}
          {error ? (
            <div className="clients-v2__inline-feedback clients-v2__inline-feedback--error">
              {error}
            </div>
          ) : null}
        </article>

        <article className="leads-v2__panel leads-v2__panel--notes">
          <div className="leads-v2__section-header">
            <div>
              <span>Siguiente bloque</span>
              <h3>Scoring v1</h3>
            </div>
          </div>
          <div className="leads-v2__step-list">
            <div>
              <strong>1. Normalizar</strong>
              <span>Contacto, conversaciones y mensajes del hilo completo.</span>
            </div>
            <div>
              <strong>2. Puntuar</strong>
              <span>Reglas v1: intencion, urgencia, presupuesto, autoridad y objeciones.</span>
            </div>
            <div>
              <strong>3. Alertar</strong>
              <span>Solo leads prioritarios y siempre "Responder desde Grow Level".</span>
            </div>
          </div>
        </article>
      </section>

      <section className="leads-v2__panel leads-v2__quality-panel">
        <div className="leads-v2__section-header">
          <div>
            <span>Calidad del scoring</span>
            <h3>Calificacion automatica</h3>
          </div>
          <small>
            {reviewSummary
              ? `${reviewSummary.scored} calificados de ${reviewSummary.total}`
              : "Resumen pendiente"}
          </small>
        </div>

        <div className="leads-v2__quality-grid">
          <article>
            <span>Calificados</span>
            <strong>{reviewSummary?.scored ?? 0}</strong>
            <small>leads con etiqueta automatica</small>
          </article>
          <article>
            <span>Acierto revisado</span>
            <strong>{formatAccuracy(reviewSummary)}</strong>
            <small>
              {reviewSummary?.agreed ?? 0} aciertos / {reviewSummary?.reviewed ?? 0} revisados
            </small>
          </article>
          <article>
            <span>Corregidos</span>
            <strong>{reviewSummary?.corrected ?? 0}</strong>
            <small>casos para ajustar reglas</small>
          </article>
          <article>
            <span>Sin score</span>
            <strong>{reviewSummary?.no_score ?? 0}</strong>
            <small>faltan por recalcular</small>
          </article>
          <article>
            <span>Falsos agendados</span>
            <strong>{reviewSummary?.appointment_false_positive ?? 0}</strong>
            <small>marcados agendado pero corregidos</small>
          </article>
          <article>
            <span>Agendados no detectados</span>
            <strong>{reviewSummary?.appointment_missed ?? 0}</strong>
            <small>ajustados manualmente a agendado</small>
          </article>
        </div>

        <div className="leads-v2__filter-row">
          <div className="leads-v2__filter-group">
            {REVIEW_FILTERS.map((filter) => (
              <button
                key={filter.value}
                type="button"
                className={
                  reviewFilter === filter.value
                    ? "dashboard-v2__ghost-button is-selected"
                    : "dashboard-v2__ghost-button"
                }
                onClick={() => {
                  setFeedback(null);
                  setReviewFilter(filter.value);
                }}
                disabled={isImportingConversations}
              >
                {filter.label}
              </button>
            ))}
          </div>
          <label className="leads-v2__field leads-v2__field--compact">
            <span>Etiqueta automatica</span>
            <select
              value={categoryFilter}
              disabled={isImportingConversations}
              onChange={(event) => {
                setFeedback(null);
                setCategoryFilter(event.target.value);
              }}
            >
              <option value="all">Todas</option>
              {REVIEW_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {formatCategory(category)}
                </option>
              ))}
              <option value="sin_score">Sin score</option>
            </select>
          </label>
        </div>
      </section>

      <section className="leads-v2__panel leads-v2__panel--list">
        <div className="leads-v2__section-header">
          <div>
            <span>Leads</span>
            <h3>Bandeja de precalificacion</h3>
          </div>
          <small>{formatLeadDate(leads[0]?.last_message_at ?? null)}</small>
        </div>

        <div className="leads-v2__lead-list">
          {leads.length > 0 ? (
            leads.map((lead) => {
              const score = lead.latest_score;
              const reviewState = getLeadReviewState(lead);
              const latestBody =
                lead.latest_message?.body ||
                lead.latest_conversation?.last_message_body ||
                "Sin mensaje reciente.";
              return (
                <article key={lead.id} className="leads-v2__lead-card">
                  <div className="leads-v2__lead-main">
                    <div>
                      <span className="leads-v2__source">{lead.provider.toUpperCase()}</span>
                      <h3>{formatLeadName(lead)}</h3>
                      <p>{latestBody}</p>
                    </div>
                    <div className={`leads-v2__score ${getCategoryClass(score?.category)}`}>
                      <strong>{score ? score.score : "--"}</strong>
                      <span>{formatCategory(score?.category)}</span>
                    </div>
                  </div>

                  <div className="leads-v2__lead-meta">
                    <span>{lead.phone ?? "Telefono pendiente"}</span>
                    <span>{lead.email ?? "Email pendiente"}</span>
                    <span>{formatLeadDate(lead.last_message_at)}</span>
                    <span>{lead.latest_conversation?.channel ?? "Canal sin clasificar"}</span>
                    <span className={`leads-v2__review-chip ${reviewState.className}`}>
                      {reviewState.label}
                    </span>
                  </div>

                  {score ? (
                    <div className="leads-v2__score-detail">
                      <p>{score.summary ?? "Score calculado sin resumen."}</p>
                      <div className="leads-v2__reason-list">
                        {score.reasons.slice(0, 4).map((reason) => (
                          <span key={reason}>{reason}</span>
                        ))}
                        {score.objections.slice(0, 3).map((objection) => (
                          <span key={objection}>Objecion: {objection}</span>
                        ))}
                      </div>
                      <small>{score.next_best_action ?? "Siguiente accion pendiente."}</small>
                    </div>
                  ) : null}

                  <div className="leads-v2__lead-footer">
                    <div className="leads-v2__tags">
                      {(lead.tags.length ? lead.tags : ["sin tags"]).slice(0, 4).map((tag) => (
                        <span key={tag}>{formatTagLabel(tag)}</span>
                      ))}
                    </div>
                    <div className="leads-v2__lead-actions">
                      <button
                        type="button"
                        className="dashboard-v2__ghost-button"
                        onClick={() => {
                          void handleOpenLeadDetail(lead);
                        }}
                        disabled={isLoadingDetail || isImportingConversations}
                      >
                        {isLoadingDetail ? "Abriendo..." : "Ver hilo"}
                      </button>
                      <button
                        type="button"
                        className="dashboard-v2__ghost-button"
                        onClick={() => {
                          void handleScoreLead(lead);
                        }}
                        disabled={isScoring || scoringLeadId === lead.id || isImportingConversations}
                      >
                        {scoringLeadId === lead.id ? "Puntuando..." : "Puntuar"}
                      </button>
                      {lead.contact_url || lead.latest_conversation?.conversation_url ? (
                        <a
                          className="dashboard-v2__text-link"
                          href={lead.latest_conversation?.conversation_url ?? lead.contact_url ?? "#"}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Abrir Grow Level
                        </a>
                      ) : (
                        <small>Link directo pendiente de plantilla GHL</small>
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          ) : (
            <div className="leads-v2__empty-state">
              <strong>No hay leads sincronizados todavia.</strong>
              <span>
                Usa "Sincronizar muestra GHL" para traer conversaciones reales en modo seguro.
              </span>
            </div>
          )}
        </div>

        {leads.length > 0 ? (
          <div className="leads-v2__load-more">
            <span>
              Mostrando {leads.length} leads
              {hasMoreLeads ? "" : " - no hay mas por cargar"}
            </span>
            <button
              type="button"
              className="dashboard-v2__ghost-button"
              onClick={() => {
                void handleLoadMoreLeads();
              }}
              disabled={!hasMoreLeads || isLoadingMore || isImportingConversations}
            >
              {isLoadingMore ? "Cargando..." : "Cargar mas"}
            </button>
          </div>
        ) : null}
      </section>

      {selectedLeadDetail ? (
        <div
          className="leads-v2__detail-overlay"
          role="presentation"
          onClick={() => {
            setSelectedLeadDetail(null);
          }}
        >
          <aside
            className="leads-v2__detail-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={`Hilo de ${formatLeadName(selectedLeadDetail)}`}
            onClick={(event) => {
              event.stopPropagation();
            }}
          >
            <div className="leads-v2__detail-header">
              <div>
                <span>Hilo completo</span>
                <h3>{formatLeadName(selectedLeadDetail)}</h3>
                <p>
                  {selectedLeadDetail.messages.length} mensajes -{" "}
                  {selectedLeadDetail.conversations.length} conversaciones guardadas
                </p>
              </div>
              <button
                type="button"
                className="dashboard-v2__ghost-button"
                onClick={() => {
                  setSelectedLeadDetail(null);
                }}
              >
                Cerrar
              </button>
            </div>

            {selectedLeadDetail.latest_score ? (
              <div className="leads-v2__detail-score">
                <div className={`leads-v2__score ${getCategoryClass(selectedLeadDetail.latest_score.category)}`}>
                  <strong>{selectedLeadDetail.latest_score.score}</strong>
                  <span>{formatCategory(selectedLeadDetail.latest_score.category)}</span>
                </div>
                <div>
                  <strong>{selectedLeadDetail.latest_score.summary ?? "Score sin resumen."}</strong>
                  <p>{selectedLeadDetail.latest_score.next_best_action ?? "Siguiente accion pendiente."}</p>
                  <div className="leads-v2__reason-list">
                    {selectedLeadDetail.latest_score.reasons.slice(0, 5).map((reason) => (
                      <span key={reason}>{reason}</span>
                    ))}
                    {selectedLeadDetail.latest_score.objections.slice(0, 3).map((objection) => (
                      <span key={objection}>Objecion: {objection}</span>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            <div className="leads-v2__feedback-panel">
              <div>
                <span>Calibrar lectura</span>
                <strong>
                  {selectedLeadDetail.latest_feedback
                    ? "Ajuste guardado"
                    : "Lectura automatica activa"}
                </strong>
              </div>
              <div className="leads-v2__feedback-actions">
                <button
                  type="button"
                  className={
                    selectedLeadDetail.latest_feedback?.classification_feedback === "correct"
                      ? "dashboard-v2__ghost-button is-selected"
                      : "dashboard-v2__ghost-button"
                  }
                  onClick={() => {
                    void handleSaveLeadFeedback({ classification_feedback: "correct" });
                  }}
                  disabled={isSavingFeedback || isImportingConversations}
                >
                  La lectura esta bien
                </button>
                <button
                  type="button"
                  className={
                    selectedLeadDetail.latest_feedback?.classification_feedback === "incorrect"
                      ? "dashboard-v2__ghost-button is-selected"
                      : "dashboard-v2__ghost-button"
                  }
                  onClick={() => {
                    void handleSaveLeadFeedback({ classification_feedback: "incorrect" });
                  }}
                  disabled={isSavingFeedback || isImportingConversations}
                >
                  Ajustar lectura
                </button>
                <button
                  type="button"
                  className={
                    selectedLeadDetail.latest_feedback?.appointment_feedback === "yes"
                      ? "dashboard-v2__ghost-button is-selected"
                      : "dashboard-v2__ghost-button"
                  }
                  onClick={() => {
                    void handleSaveLeadFeedback({ appointment_feedback: "yes" });
                  }}
                  disabled={isSavingFeedback || isImportingConversations}
                >
                  Si agendo
                </button>
                <button
                  type="button"
                  className={
                    selectedLeadDetail.latest_feedback?.appointment_feedback === "no"
                      ? "dashboard-v2__ghost-button is-selected"
                      : "dashboard-v2__ghost-button"
                  }
                  onClick={() => {
                    void handleSaveLeadFeedback({ appointment_feedback: "no" });
                  }}
                  disabled={isSavingFeedback || isImportingConversations}
                >
                  No agendo
                </button>
              </div>
              <div className="leads-v2__category-review">
                <span>Lectura final</span>
                <small>
                  Sistema: {formatCategory(selectedLeadDetail.latest_score?.category)}
                  {selectedLeadDetail.latest_feedback?.corrected_category
                    ? ` / Ajustada: ${formatCategory(
                        selectedLeadDetail.latest_feedback.corrected_category,
                      )}`
                    : ""}
                </small>
                <div className="leads-v2__feedback-actions">
                  {REVIEW_CATEGORIES.map((category) => (
                    <button
                      key={category}
                      type="button"
                      className={
                        selectedLeadDetail.latest_feedback?.corrected_category === category
                          ? "dashboard-v2__ghost-button is-selected"
                          : "dashboard-v2__ghost-button"
                      }
                      onClick={() => {
                        void handleSaveLeadFeedback({
                          corrected_category: category,
                          classification_feedback:
                            selectedLeadDetail.latest_score?.category === category
                              ? "correct"
                              : "incorrect",
                        });
                      }}
                      disabled={isSavingFeedback || isImportingConversations}
                    >
                      {formatCategory(category)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="leads-v2__thread">
              {selectedLeadDetail.messages.length > 0 ? (
                selectedLeadDetail.messages.map((message) => {
                  const direction = message.direction?.toLowerCase() === "inbound" ? "inbound" : "outbound";
                  return (
                    <article key={message.id} className={`leads-v2__message is-${direction}`}>
                      <div>
                        <span>{direction === "inbound" ? "Lead" : "Equipo"}</span>
                        <small>{formatMessageDate(message.sent_at ?? message.created_at)}</small>
                      </div>
                      <p>{message.body ?? "Mensaje sin contenido."}</p>
                    </article>
                  );
                })
              ) : (
                <div className="leads-v2__empty-state">
                  <strong>Este lead aun no tiene hilo guardado.</strong>
                  <span>Sincroniza la muestra para traer los mensajes completos desde Grow Level.</span>
                </div>
              )}
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
