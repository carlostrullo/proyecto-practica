import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import {
  architectureLayers,
  dashboardCharts,
  dashboardClientOverview,
  dashboardFocusItems,
  dashboardMetricCards,
  dashboardTimeline,
  reportRuns,
  reportTemplates,
} from "./data";
import type { AuthActions } from "./types";


type ClientRecord = {
  id: number;
  name: string;
  vertical: string | null;
  owner_name: string | null;
  status: string;
  channels: string[];
  assigned_user_sub: string | null;
  assigned_user_email: string | null;
  assigned_user_name: string | null;
  report_mode: string;
  report_frequency: string;
  report_day_of_month: number | null;
  report_timezone: string | null;
  report_enabled: boolean;
  next_report_at: string | null;
  last_sync_at: string | null;
  created_at: string;
  updated_at: string;
};

type MetaConnectionRecord = {
  id: number;
  client_id: number;
  provider: string;
  status: string;
  meta_user_id: string | null;
  meta_user_name: string | null;
  permissions: string[];
  expires_at: string | null;
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
};

type MetaAdAccountRecord = {
  id: number;
  meta_account_id: string;
  meta_account_ref: string | null;
  name: string;
  currency: string | null;
  timezone_name: string | null;
  account_status: string | null;
  business_name: string | null;
  is_selected: boolean;
  created_at: string;
  updated_at: string;
};

type MetaOverviewRecord = {
  client_id: number;
  client_name: string;
  connection: MetaConnectionRecord | null;
  ad_accounts: MetaAdAccountRecord[];
};

type MetaOAuthStartResponse = {
  authorization_url: string;
  state: string;
};

type MetaConnectResult = {
  client_id: number;
  client_name: string;
  imported_accounts: number;
  connection: MetaConnectionRecord;
  ad_accounts: MetaAdAccountRecord[];
};

type AssignmentFormState = {
  assigned_user_sub: string;
  assigned_user_email: string;
  assigned_user_name: string;
};

type ReportFormState = {
  report_mode: string;
  report_frequency: string;
  report_day_of_month: string;
  report_timezone: string;
  report_enabled: boolean;
  next_report_at: string;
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
  insights: string[];
  recommendations: string[];
  account_breakdown: ReportAccountBreakdownRecord[];
  warnings: string[];
};

type ReportHistoryRecord = {
  id: number;
  client_id: number;
  client_name: string;
  report_type: string;
  status: string;
  period_start: string;
  period_end: string;
  currency: string | null;
  accounts_count: number;
  metrics: ReportMetricsRecord;
  created_at: string;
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


function formatDate(value: string | null) {
  if (!value) {
    return "Por definir";
  }

  return new Intl.DateTimeFormat("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T00:00:00`));
}


function formatSync(value: string | null) {
  if (!value) {
    return "Sin sincronizar";
  }

  return new Intl.DateTimeFormat("es-CO", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatDateForInput(value: string | null) {
  if (!value) {
    return "";
  }

  return value.slice(0, 10);
}

function toDateInputValue(value: Date) {
  return value.toISOString().slice(0, 10);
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
    maximumFractionDigits: 0,
  }).format(value);
}

function formatPercent(value: number) {
  return `${new Intl.NumberFormat("es-CO", {
    maximumFractionDigits: 2,
  }).format(value)}%`;
}

function isMetaReconnectMessage(value: string | null) {
  if (!value) {
    return false;
  }

  const normalized = value.toLowerCase();
  return (
    normalized.includes("meta") &&
    (normalized.includes("inicia sesion") ||
      normalized.includes("expiro") ||
      normalized.includes("revocada") ||
      normalized.includes("access token") ||
      normalized.includes("oauth"))
  );
}

function getAccountStatusLabel(value: string | null) {
  switch (value) {
    case "1":
      return "Activa";
    case "2":
      return "Deshabilitada";
    case "3":
      return "Pendiente";
    case "101":
      return "Revision";
    default:
      return value ?? "Sin estado";
  }
}

function formatPermission(permission: string) {
  return permission.replace(/_/g, " ");
}

function getStatusTone(status: string) {
  return status.trim().toLowerCase();
}

function DashboardLineChart({
  values,
  labels,
}: {
  values: number[];
  labels: string[];
}) {
  const width = 320;
  const height = 170;
  const padding = 16;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = Math.max(max - min, 1);

  const points = values
    .map((value, index) => {
      const x = padding + (index * (width - padding * 2)) / (values.length - 1);
      const y =
        height -
        padding -
        ((value - min) / range) * (height - padding * 2);
      return `${x},${y}`;
    })
    .join(" ");

  const areaPoints = `${padding},${height - padding} ${points} ${
    width - padding
  },${height - padding}`;

  return (
    <div className="dashboard-chart">
      <svg
        className="dashboard-chart__svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Grafica de flujo de reportes"
      >
        {[0, 1, 2, 3].map((line) => {
          const y = padding + (line * (height - padding * 2)) / 3;
          return (
            <line
              key={line}
              x1={padding}
              y1={y}
              x2={width - padding}
              y2={y}
              className="dashboard-chart__grid"
            />
          );
        })}
        <polygon points={areaPoints} className="dashboard-chart__area" />
        <polyline points={points} className="dashboard-chart__line" />
        {values.map((value, index) => {
          const [x, y] = points.split(" ")[index].split(",").map(Number);
          return <circle key={`${value}-${labels[index]}`} cx={x} cy={y} r="4" className="dashboard-chart__dot" />;
        })}
      </svg>

      <div className="dashboard-chart__labels">
        {labels.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
    </div>
  );
}

function DashboardBarChart({
  values,
  labels,
}: {
  values: number[];
  labels: string[];
}) {
  const max = Math.max(...values);

  return (
    <div className="dashboard-bar-chart">
      <div className="dashboard-bar-chart__bars">
        {values.map((value, index) => (
          <div key={`${labels[index]}-${value}`} className="dashboard-bar-chart__item">
            <div
              className="dashboard-bar-chart__bar"
              style={{ height: `${(value / max) * 100}%` }}
            />
            <span>{labels[index]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}


export function DashboardPage({ auth }: { auth: AuthActions }) {
  return (
    <div className="dashboard-v2">
      <section className="dashboard-v2__metrics">
        {dashboardMetricCards.map((card) => (
          <article key={card.label} className="dashboard-v2__metric-card">
            <div className="dashboard-v2__metric-top">
              <div>
                <span>{card.label}</span>
                <strong>{card.value}</strong>
              </div>
              <div className="dashboard-v2__metric-icon">{card.icon}</div>
            </div>
            <small>
              <b>{card.trend}</b> {card.helper}
            </small>
          </article>
        ))}
      </section>

      <section className="dashboard-v2__charts">
        <article className="dashboard-v2__chart-card">
          <div className="dashboard-v2__chart-header">
            <div>
              <span>Resumen</span>
              <h3>{dashboardCharts[0].title}</h3>
            </div>
            <small>{dashboardCharts[0].subtitle}</small>
          </div>
          <DashboardLineChart
            values={dashboardCharts[0].values}
            labels={dashboardCharts[0].labels}
          />
          <p>{dashboardCharts[0].footer}</p>
        </article>

        <article className="dashboard-v2__chart-card">
          <div className="dashboard-v2__chart-header">
            <div>
              <span>Ritmo</span>
              <h3>{dashboardCharts[1].title}</h3>
            </div>
            <small>{dashboardCharts[1].subtitle}</small>
          </div>
          <DashboardBarChart
            values={dashboardCharts[1].values}
            labels={dashboardCharts[1].labels}
          />
          <p>{dashboardCharts[1].footer}</p>
        </article>

        <article className="dashboard-v2__focus-card">
          <div className="dashboard-v2__chart-header">
            <div>
              <span>Foco diario</span>
              <h3>Estado general</h3>
            </div>
            <small>{auth.sessionStatusLabel}</small>
          </div>

          <div className="dashboard-v2__focus-list">
            {dashboardFocusItems.map((item) => (
              <div key={item.label} className="dashboard-v2__focus-item">
                <div>
                  <span>{item.label}</span>
                  <strong>{item.value}</strong>
                </div>
                <p>{item.note}</p>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="dashboard-v2__content">
        <article className="dashboard-v2__table-card">
          <div className="dashboard-v2__section-header">
            <div>
              <span>Clientes</span>
              <h3>Cartera en seguimiento</h3>
            </div>
            <Link className="dashboard-v2__text-link" to="/clients">
              Ver todos
            </Link>
          </div>

          <div className="dashboard-v2__table-wrap">
            <table className="dashboard-v2__table">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Owner</th>
                  <th>Formato</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {dashboardClientOverview.map((item) => (
                  <tr key={item.client}>
                    <td>
                      <strong>{item.client}</strong>
                      <span>{item.vertical}</span>
                    </td>
                    <td>{item.owner}</td>
                    <td>{item.cadence}</td>
                    <td>
                      <span className={`dashboard-v2__status dashboard-v2__status--${item.status.toLowerCase()}`}>
                        {item.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className="dashboard-v2__timeline-card">
          <div className="dashboard-v2__section-header">
            <div>
              <span>Produccion</span>
              <h3>Cola del dia</h3>
            </div>
            <button
              type="button"
              className="dashboard-v2__ghost-button"
              onClick={() => {
                void auth.handleFetchSession();
              }}
              disabled={auth.isCallingApi}
            >
              {auth.isCallingApi ? "Consultando..." : "Validar sesion"}
            </button>
          </div>

          <div className="dashboard-v2__timeline">
            {dashboardTimeline.map((item) => (
              <article key={item.title} className="dashboard-v2__timeline-item">
                <div className="dashboard-v2__timeline-dot" />
                <div>
                  <strong>{item.title}</strong>
                  <span>{item.time}</span>
                  <p>{item.detail}</p>
                </div>
              </article>
            ))}
          </div>

          <div className="dashboard-v2__session-card">
            <span>Sesion</span>
            <strong>{auth.primaryIdentity}</strong>
            <small>{auth.apiFeedback}</small>
          </div>
        </article>
      </section>
    </div>
  );
}

export function ClientsPage({ auth }: { auth: AuthActions }) {
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<number | null>(null);
  const [metaOverview, setMetaOverview] = useState<MetaOverviewRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isMetaLoading, setIsMetaLoading] = useState(false);
  const [isSavingAssignment, setIsSavingAssignment] = useState(false);
  const [isSavingReport, setIsSavingReport] = useState(false);
  const [isSavingAccounts, setIsSavingAccounts] = useState(false);
  const [isStartingOAuth, setIsStartingOAuth] = useState(false);
  const [isSyncingMeta, setIsSyncingMeta] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [metaFeedback, setMetaFeedback] = useState<string | null>(null);
  const [assignmentFeedback, setAssignmentFeedback] = useState<string | null>(null);
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);
  const [selectedAccountIds, setSelectedAccountIds] = useState<number[]>([]);
  const [accountFilter, setAccountFilter] = useState("");
  const [assignmentForm, setAssignmentForm] = useState<AssignmentFormState>({
    assigned_user_sub: "",
    assigned_user_email: "",
    assigned_user_name: "",
  });
  const [reportForm, setReportForm] = useState<ReportFormState>({
    report_mode: "manual",
    report_frequency: "monthly",
    report_day_of_month: "",
    report_timezone: "America/Bogota",
    report_enabled: false,
    next_report_at: "",
  });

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

  const updateClientInState = (nextClient: ClientRecord) => {
    setClients((current) =>
      current.map((client) => (client.id === nextClient.id ? nextClient : client)),
    );
  };

  const loadClients = async (preferredClientId?: number | null) => {
    setIsLoading(true);
    setError(null);

    try {
      const payload = await requestApi<ClientRecord[]>("/clients");
      setClients(payload);
      setSelectedClientId((current) => {
        const desired = preferredClientId ?? current;
        if (desired && payload.some((client) => client.id === desired)) {
          return desired;
        }
        return payload[0]?.id ?? null;
      });
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "Error cargando clientes.";
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const loadMetaOverview = async (clientId: number) => {
    setIsMetaLoading(true);
    setMetaError(null);

    try {
      const payload = await requestApi<MetaOverviewRecord>(`/clients/${clientId}/meta`);
      setMetaOverview(payload);
      setSelectedAccountIds(
        payload.ad_accounts
          .filter((account) => account.is_selected)
          .map((account) => account.id),
      );
      setMetaFeedback(null);
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo cargar la integracion Meta.";
      setMetaError(message);
      setMetaOverview(null);
    } finally {
      setIsMetaLoading(false);
    }
  };

  useEffect(() => {
    void loadClients();
  }, []);

  const selectedClient =
    clients.find((client) => client.id === selectedClientId) ?? null;

  useEffect(() => {
    if (!selectedClient) {
      setMetaOverview(null);
      setSelectedAccountIds([]);
      setAssignmentForm({
        assigned_user_sub: "",
        assigned_user_email: "",
        assigned_user_name: "",
      });
      setReportForm({
        report_mode: "manual",
        report_frequency: "monthly",
        report_day_of_month: "",
        report_timezone: "America/Bogota",
        report_enabled: false,
        next_report_at: "",
      });
      return;
    }

    setAssignmentForm({
      assigned_user_sub: selectedClient.assigned_user_sub ?? "",
      assigned_user_email: selectedClient.assigned_user_email ?? "",
      assigned_user_name: selectedClient.assigned_user_name ?? "",
    });
    setReportForm({
      report_mode: selectedClient.report_mode || "manual",
      report_frequency: selectedClient.report_frequency || "monthly",
      report_day_of_month: selectedClient.report_day_of_month
        ? String(selectedClient.report_day_of_month)
        : "",
      report_timezone: selectedClient.report_timezone || "America/Bogota",
      report_enabled: selectedClient.report_enabled,
      next_report_at: formatDateForInput(selectedClient.next_report_at),
    });
    setAccountFilter("");
    setMetaFeedback(null);
    setAssignmentFeedback(null);
    setReportFeedback(null);
    void loadMetaOverview(selectedClient.id);
  }, [selectedClientId]);

  const highlightedClient = selectedClient ?? clients[0] ?? null;
  const clientsInReview = clients.filter((client) =>
    ["revision", "aprobar"].includes(getStatusTone(client.status)),
  ).length;
  const clientsWithReport = clients.filter((client) => client.next_report_at).length;
  const metaConnectedClients = clients.filter((client) =>
    client.channels.includes("Meta Ads"),
  ).length;
  const automatedClients = clients.filter((client) => client.report_enabled).length;
  const connectedChannels = new Set(
    clients.flatMap((client) => client.channels),
  ).size;
  const filteredAccounts = metaOverview
    ? metaOverview.ad_accounts.filter((account) => {
        const haystack = `${account.name} ${account.meta_account_id} ${
          account.currency ?? ""
        }`.toLowerCase();
        return haystack.includes(accountFilter.trim().toLowerCase());
      })
    : [];
  const selectedAccountsCount = selectedAccountIds.length;
  const selectedActiveAccounts = metaOverview
    ? metaOverview.ad_accounts.filter((account) => selectedAccountIds.includes(account.id))
    : [];
  const connectionOwnerLabel =
    metaOverview?.connection?.meta_user_name ??
    metaOverview?.connection?.meta_user_id ??
    selectedClient?.name ??
    "Sin conexion";

  const handleOpenMetaOAuth = async () => {
    if (!selectedClient) {
      return;
    }

    setIsStartingOAuth(true);
    setMetaFeedback(null);
    setMetaError(null);

    try {
      const payload = await requestApi<MetaOAuthStartResponse>(
        `/clients/${selectedClient.id}/meta/oauth/start`,
        { method: "POST" },
      );
      const popup = window.open(payload.authorization_url, "_blank");
      if (popup) {
        popup.opener = null;
        popup.focus();
        setMetaFeedback(
          "Se abrio Meta en otra pestana. Cuando termines la autorizacion, vuelve aqui y pulsa actualizar vista.",
        );
      } else {
        setMetaFeedback(
          "El navegador bloqueo la nueva pestana. Permite ventanas emergentes para Altinea y vuelve a intentar.",
        );
      }
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo iniciar la conexion con Meta.";
      setMetaError(message);
    } finally {
      setIsStartingOAuth(false);
    }
  };

  const handleSyncMeta = async () => {
    if (!selectedClient) {
      return;
    }

    setIsSyncingMeta(true);
    setMetaFeedback(null);
    setMetaError(null);

    try {
      const payload = await requestApi<MetaConnectResult>(
        `/clients/${selectedClient.id}/meta/sync`,
        { method: "POST" },
      );
      setMetaOverview({
        client_id: payload.client_id,
        client_name: payload.client_name,
        connection: payload.connection,
        ad_accounts: payload.ad_accounts,
      });
      setSelectedAccountIds(
        payload.ad_accounts
          .filter((account) => account.is_selected)
          .map((account) => account.id),
      );
      if (selectedClient) {
        updateClientInState({
          ...selectedClient,
          channels: selectedClient.channels.includes("Meta Ads")
            ? selectedClient.channels
            : [...selectedClient.channels, "Meta Ads"],
          last_sync_at:
            payload.connection.last_synced_at ?? selectedClient.last_sync_at,
        });
      }
      setMetaFeedback(
        `Meta se sincronizo de nuevo. ${payload.imported_accounts} cuentas revisadas en esta corrida.`,
      );
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo sincronizar Meta.";
      setMetaError(message);
    } finally {
      setIsSyncingMeta(false);
    }
  };

  const handleSaveAccountSelection = async () => {
    if (!selectedClient) {
      return;
    }

    setIsSavingAccounts(true);
    setMetaFeedback(null);
    setMetaError(null);

    try {
      const payload = await requestApi<MetaOverviewRecord>(
        `/clients/${selectedClient.id}/meta/accounts`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            selected_account_ids: selectedAccountIds,
          }),
        },
      );
      setMetaOverview(payload);
      setSelectedAccountIds(
        payload.ad_accounts
          .filter((account) => account.is_selected)
          .map((account) => account.id),
      );
      setMetaFeedback("La seleccion de cuentas publicitarias fue guardada.");
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo guardar la seleccion de cuentas.";
      setMetaError(message);
    } finally {
      setIsSavingAccounts(false);
    }
  };

  const handleSaveAssignment = async () => {
    if (!selectedClient) {
      return;
    }

    setIsSavingAssignment(true);
    setAssignmentFeedback(null);

    try {
      const payload = await requestApi<ClientRecord>(
        `/clients/${selectedClient.id}/assignment`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            assigned_user_sub: assignmentForm.assigned_user_sub || null,
            assigned_user_email: assignmentForm.assigned_user_email || null,
            assigned_user_name: assignmentForm.assigned_user_name || null,
          }),
        },
      );
      updateClientInState(payload);
      setAssignmentFeedback("El responsable del cliente fue actualizado.");
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo actualizar el responsable.";
      setAssignmentFeedback(message);
    } finally {
      setIsSavingAssignment(false);
    }
  };

  const handleSaveReportSettings = async () => {
    if (!selectedClient) {
      return;
    }

    setIsSavingReport(true);
    setReportFeedback(null);

    try {
      const payload = await requestApi<ClientRecord>(
        `/clients/${selectedClient.id}/report-settings`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            report_mode: reportForm.report_mode,
            report_frequency: reportForm.report_frequency,
            report_day_of_month: reportForm.report_day_of_month
              ? Number(reportForm.report_day_of_month)
              : null,
            report_timezone: reportForm.report_timezone || "America/Bogota",
            report_enabled: reportForm.report_enabled,
            next_report_at: reportForm.next_report_at || null,
          }),
        },
      );
      updateClientInState(payload);
      setReportFeedback("La programacion del reporte fue guardada.");
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo guardar la programacion.";
      setReportFeedback(message);
    } finally {
      setIsSavingReport(false);
    }
  };

  const handleToggleAccount = (accountId: number) => {
    setSelectedAccountIds((current) =>
      current.includes(accountId)
        ? current.filter((value) => value !== accountId)
        : [...current, accountId],
    );
  };

  return (
    <div className="clients-v2 clients-v2--integration-only">
      <section className="clients-v2__metrics">
        <article className="clients-v2__metric-card">
          <div className="clients-v2__metric-top">
            <div>
              <span>Conexiones</span>
              <strong>{clients.length}</strong>
            </div>
            <div className="clients-v2__metric-icon">CL</div>
          </div>
          <small>personas o portafolios conectados</small>
        </article>
        <article className="clients-v2__metric-card">
          <div className="clients-v2__metric-top">
            <div>
              <span>Clientes activos</span>
              <strong>{selectedAccountsCount}</strong>
            </div>
            <div className="clients-v2__metric-icon">MT</div>
          </div>
          <small>cuentas seleccionadas para reportes</small>
        </article>
        <article className="clients-v2__metric-card">
          <div className="clients-v2__metric-top">
            <div>
              <span>Automatizados</span>
              <strong>{automatedClients}</strong>
            </div>
            <div className="clients-v2__metric-icon">AT</div>
          </div>
          <small>reportes con ejecucion activa</small>
        </article>
        <article className="clients-v2__metric-card">
          <div className="clients-v2__metric-top">
            <div>
              <span>Importador</span>
              <strong>{connectionOwnerLabel.split(" ")[0] ?? "-"}</strong>
            </div>
            <div className="clients-v2__metric-icon">AD</div>
          </div>
          <small>{connectionOwnerLabel}</small>
        </article>
      </section>

      {isLoading ? (
        <div className="clients-v2__full-card">
          <strong>Cargando clientes...</strong>
          <span>Estamos preparando la vista operativa.</span>
        </div>
      ) : error ? (
        <div className="clients-v2__full-card clients-v2__full-card--error">
          <strong>No pudimos cargar los clientes</strong>
          <span>{error}</span>
        </div>
      ) : clients.length === 0 ? (
        <div className="clients-v2__full-card">
          <strong>Aun no hay clientes</strong>
          <span>Crea el primer cliente desde el backend para iniciar la operacion.</span>
        </div>
      ) : (
        <>
          <section className="clients-v2__content">
            <article className="clients-v2__table-card">
              <div className="clients-v2__section-header">
                <div>
                  <span>Cartera</span>
                  <h3>Clientes activos</h3>
                </div>
                <div className="clients-v2__header-actions">
                  <label className="clients-v2__connection-select">
                    <span>Conexion Meta</span>
                    <select
                      value={selectedClientId ?? ""}
                      onChange={(event) => {
                        setSelectedClientId(Number(event.target.value));
                      }}
                    >
                      {clients.map((client) => (
                        <option key={client.id} value={client.id}>
                          {client.id === selectedClientId ? connectionOwnerLabel : client.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="dashboard-v2__ghost-button"
                    onClick={() => {
                      void loadClients(selectedClientId);
                    }}
                  >
                    Actualizar cartera
                  </button>
                </div>
              </div>

              <div className="clients-v2__table-wrap">
                <table className="clients-v2__table">
                  <thead>
                    <tr>
                      <th>Cliente</th>
                      <th>Importado por</th>
                      <th>Detalles</th>
                      <th>Estado</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {selectedActiveAccounts.length > 0 ? (
                      selectedActiveAccounts.map((account) => (
                        <tr key={account.id} className="clients-v2__table-row is-selected">
                          <td>
                            <strong>{account.name}</strong>
                            <span>Moneda: {account.currency ?? "Sin moneda"}</span>
                          </td>
                          <td>
                            <strong>{connectionOwnerLabel}</strong>
                            <span>{selectedClient?.assigned_user_email ?? "Conexion Meta"}</span>
                          </td>
                          <td>
                            <div className="clients-v2__table-chip-row">
                              <span>Reporte {selectedClient?.report_mode || "Manual"}</span>
                              <span>{account.meta_account_ref ?? account.meta_account_id}</span>
                              <span>Sync {formatSync(metaOverview?.connection?.last_synced_at ?? selectedClient?.last_sync_at ?? null)}</span>
                            </div>
                          </td>
                          <td>
                            <span className="workspace-status workspace-status--active">
                              {getAccountStatusLabel(account.account_status)}
                            </span>
                          </td>
                          <td>
                            <Link className="dashboard-v2__text-link" to="/reports">
                              Reportar
                            </Link>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5}>
                          <strong>No hay clientes activos seleccionados</strong>
                          <span>Marca las cuentas que entraran a reportes en el bloque inferior y guarda la seleccion.</span>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </article>

            <article className="clients-v2__detail-card">
              <div className="clients-v2__section-header">
                <div>
                  <span>Foco</span>
                  <h3>Ficha de conexion</h3>
                </div>
                <Link className="dashboard-v2__text-link" to="/reports">
                  Ir a reportes
                </Link>
              </div>

              {highlightedClient ? (
                <>
                  <strong className="clients-v2__focus-title">
                    {connectionOwnerLabel}
                  </strong>
                  <p>
                    Esta conexion importo {metaOverview?.ad_accounts.length ?? 0} cuentas
                    desde Meta. {selectedAccountsCount} estan activas para reportes.
                  </p>

                  <div className="clients-v2__channel-list">
                    {highlightedClient.channels.map((channel) => (
                      <span key={channel} className="clients-v2__channel-chip">
                        {channel}
                      </span>
                    ))}
                  </div>

                  <div className="clients-v2__detail-grid">
                    <div className="clients-v2__detail-row">
                      <span>Responsable</span>
                      <strong>
                        {highlightedClient.assigned_user_name ??
                          highlightedClient.owner_name ??
                          "Sin responsable"}
                      </strong>
                    </div>
                    <div className="clients-v2__detail-row">
                      <span>Correo</span>
                      <strong>
                        {highlightedClient.assigned_user_email ?? "Pendiente"}
                      </strong>
                    </div>
                    <div className="clients-v2__detail-row">
                      <span>Modo</span>
                      <strong>{highlightedClient.report_mode}</strong>
                    </div>
                    <div className="clients-v2__detail-row">
                      <span>Frecuencia</span>
                      <strong>{highlightedClient.report_frequency}</strong>
                    </div>
                  </div>

                  <div className="clients-v2__focus-box">
                    <span>Accion sugerida</span>
                    <strong>
                      {highlightedClient.channels.includes("Meta Ads")
                        ? "Mantener seleccionadas solo las cuentas que deben aparecer como clientes reportables."
                        : "Conectar Meta para comenzar la importacion de cuentas y activar la automatizacion."}
                    </strong>
                  </div>
                </>
              ) : (
                <div className="clients-v2__full-card">
                  <strong>Selecciona un cliente</strong>
                  <span>La configuracion operativa aparecera aqui.</span>
                </div>
              )}
            </article>
          </section>

          <section className="clients-v2__bottom">
            <article className="clients-v2__meta-card">
              <div className="clients-v2__section-header">
                <div>
                  <span>Integracion</span>
                  <h3>Seleccion de clientes para reportes</h3>
                </div>
                <div className="clients-v2__header-actions">
                  <label className="clients-v2__connection-select">
                    <span>Conexion Meta</span>
                    <select
                      value={selectedClientId ?? ""}
                      onChange={(event) => {
                        setSelectedClientId(Number(event.target.value));
                      }}
                    >
                      {clients.map((client) => (
                        <option key={client.id} value={client.id}>
                          {client.id === selectedClientId ? connectionOwnerLabel : client.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="dashboard-v2__ghost-button"
                    onClick={() => {
                      if (selectedClientId) {
                        void loadMetaOverview(selectedClientId);
                      }
                    }}
                    disabled={isMetaLoading || !selectedClientId}
                  >
                    {isMetaLoading ? "Actualizando..." : "Actualizar vista"}
                  </button>
                </div>
              </div>

              {metaOverview?.connection ? (
                <div className="clients-v2__meta-summary">
                  <div className="clients-v2__meta-chip">
                    <span>Estado</span>
                    <strong>{metaOverview.connection.status}</strong>
                  </div>
                  <div className="clients-v2__meta-chip">
                    <span>Usuario Meta</span>
                    <strong>{metaOverview.connection.meta_user_name ?? "Sin nombre"}</strong>
                  </div>
                  <div className="clients-v2__meta-chip">
                    <span>Ultimo sync</span>
                    <strong>{formatSync(metaOverview.connection.last_synced_at)}</strong>
                  </div>
                  <div className="clients-v2__meta-chip">
                    <span>Cuentas importadas</span>
                    <strong>{metaOverview.ad_accounts.length}</strong>
                  </div>
                </div>
              ) : (
                <div className="clients-v2__focus-box">
                  <span>Meta</span>
                  <strong>
                    Todavia no hay una conexion activa para este cliente.
                  </strong>
                </div>
              )}

              <div className="clients-v2__meta-actions">
                <button
                  type="button"
                  className="login-primary-button clients-v2__action-button"
                  onClick={() => {
                    void handleOpenMetaOAuth();
                  }}
                  disabled={!selectedClient || isStartingOAuth}
                >
                  {isStartingOAuth
                    ? "Abriendo Meta..."
                    : metaOverview?.connection
                      ? "Reconectar Meta"
                      : "Conectar Meta"}
                </button>
                <button
                  type="button"
                  className="login-secondary-button clients-v2__action-button"
                  onClick={() => {
                    void handleSyncMeta();
                  }}
                  disabled={!metaOverview?.connection || isSyncingMeta}
                >
                  {isSyncingMeta ? "Sincronizando..." : "Re-sync de cuentas"}
                </button>
              </div>

              {metaFeedback ? (
                <div className="clients-v2__inline-feedback">{metaFeedback}</div>
              ) : null}
              {metaError ? (
                <div className="clients-v2__inline-feedback clients-v2__inline-feedback--error">
                  {metaError}
                </div>
              ) : null}

              {metaOverview?.connection ? (
                <>
                  <div className="clients-v2__permission-list">
                    {metaOverview.connection.permissions.map((permission) => (
                      <span
                        key={permission}
                        className="clients-v2__permission-chip"
                      >
                        {formatPermission(permission)}
                      </span>
                    ))}
                  </div>

                  <div className="clients-v2__accounts-toolbar">
                    <div className="clients-v2__accounts-search">
                      <label htmlFor="account-filter">Filtrar cuentas</label>
                      <input
                        id="account-filter"
                        type="search"
                        value={accountFilter}
                        placeholder="Nombre o account id"
                        onChange={(event) => {
                          setAccountFilter(event.target.value);
                        }}
                      />
                    </div>

                    <div className="clients-v2__accounts-actions">
                      <button
                        type="button"
                        className="dashboard-v2__ghost-button"
                        onClick={() => {
                          setSelectedAccountIds(
                            filteredAccounts.map((account) => account.id),
                          );
                        }}
                      >
                        Seleccionar visibles
                      </button>
                      <button
                        type="button"
                        className="dashboard-v2__ghost-button"
                        onClick={() => {
                          setSelectedAccountIds([]);
                        }}
                      >
                        Limpiar
                      </button>
                    </div>
                  </div>

                  <div className="clients-v2__accounts-list">
                    {filteredAccounts.length > 0 ? (
                      filteredAccounts.map((account) => {
                        const isChecked = selectedAccountIds.includes(account.id);
                        return (
                          <label
                            key={account.id}
                            className={`clients-v2__account-item${
                              isChecked ? " is-selected" : ""
                            }`}
                          >
                            <div className="clients-v2__account-main">
                              <input
                                className="clients-v2__account-checkbox"
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {
                                  handleToggleAccount(account.id);
                                }}
                              />
                              <div>
                                <strong>{account.name}</strong>
                                <span className="clients-v2__account-id">
                                  {account.meta_account_ref ?? account.meta_account_id}
                                </span>
                              </div>
                            </div>

                            <div className="clients-v2__account-meta">
                              <span>{account.currency ?? "N/A"}</span>
                              <span>{account.timezone_name ?? "Sin zona"}</span>
                              <span>{getAccountStatusLabel(account.account_status)}</span>
                            </div>
                          </label>
                        );
                      })
                    ) : (
                      <div className="clients-v2__full-card">
                        <strong>No hay cuentas para mostrar</strong>
                        <span>Prueba otro filtro o vuelve a sincronizar Meta.</span>
                      </div>
                    )}
                  </div>

                  <div className="clients-v2__form-actions">
                    <small className="clients-v2__subtle-note">
                      {selectedAccountsCount} cuentas quedaran activas para este
                      cliente.
                    </small>
                    <button
                      type="button"
                      className="login-primary-button clients-v2__action-button"
                      onClick={() => {
                        void handleSaveAccountSelection();
                      }}
                      disabled={isSavingAccounts}
                    >
                      {isSavingAccounts ? "Guardando..." : "Guardar seleccion"}
                    </button>
                  </div>
                </>
              ) : null}
            </article>

            <div className="clients-v2__side-stack">
              <article className="clients-v2__config-card">
                <div className="clients-v2__section-header">
                  <div>
                    <span>Responsable</span>
                    <h3>Asignacion interna</h3>
                  </div>
                </div>

                <div className="clients-v2__form">
                  <div className="clients-v2__field-grid">
                    <label className="clients-v2__field">
                      <span>Nombre</span>
                      <input
                        type="text"
                        value={assignmentForm.assigned_user_name}
                        onChange={(event) => {
                          setAssignmentForm((current) => ({
                            ...current,
                            assigned_user_name: event.target.value,
                          }));
                        }}
                        placeholder="Responsable del cliente"
                      />
                    </label>
                    <label className="clients-v2__field">
                      <span>Correo</span>
                      <input
                        type="email"
                        value={assignmentForm.assigned_user_email}
                        onChange={(event) => {
                          setAssignmentForm((current) => ({
                            ...current,
                            assigned_user_email: event.target.value,
                          }));
                        }}
                        placeholder="correo@altinea.co"
                      />
                    </label>
                  </div>

                  <label className="clients-v2__field">
                    <span>ID interno / sub</span>
                    <input
                      type="text"
                      value={assignmentForm.assigned_user_sub}
                      onChange={(event) => {
                        setAssignmentForm((current) => ({
                          ...current,
                          assigned_user_sub: event.target.value,
                        }));
                      }}
                      placeholder="Identificador del usuario en plataforma"
                    />
                  </label>

                  {assignmentFeedback ? (
                    <div className="clients-v2__inline-feedback">
                      {assignmentFeedback}
                    </div>
                  ) : null}

                  <div className="clients-v2__form-actions">
                    <small className="clients-v2__subtle-note">
                      Usa este bloque para dejar claro quien opera la cuenta dentro
                      del equipo.
                    </small>
                    <button
                      type="button"
                      className="login-primary-button clients-v2__action-button"
                      onClick={() => {
                        void handleSaveAssignment();
                      }}
                      disabled={!selectedClient || isSavingAssignment}
                    >
                      {isSavingAssignment ? "Guardando..." : "Guardar responsable"}
                    </button>
                  </div>
                </div>
              </article>

              <article className="clients-v2__config-card">
                <div className="clients-v2__section-header">
                  <div>
                    <span>Programacion</span>
                    <h3>Reporte mensual</h3>
                  </div>
                </div>

                <div className="clients-v2__form">
                  <div className="clients-v2__field-grid">
                    <label className="clients-v2__field">
                      <span>Modo</span>
                      <select
                        value={reportForm.report_mode}
                        onChange={(event) => {
                          setReportForm((current) => ({
                            ...current,
                            report_mode: event.target.value,
                          }));
                        }}
                      >
                        <option value="manual">Manual</option>
                        <option value="automatico">Automatico</option>
                        <option value="hibrido">Hibrido</option>
                      </select>
                    </label>
                    <label className="clients-v2__field">
                      <span>Frecuencia</span>
                      <select
                        value={reportForm.report_frequency}
                        onChange={(event) => {
                          setReportForm((current) => ({
                            ...current,
                            report_frequency: event.target.value,
                          }));
                        }}
                      >
                        <option value="monthly">Mensual</option>
                        <option value="weekly">Semanal</option>
                        <option value="on_demand">Bajo demanda</option>
                      </select>
                    </label>
                  </div>

                  <div className="clients-v2__field-grid">
                    <label className="clients-v2__field">
                      <span>Dia del mes</span>
                      <input
                        type="number"
                        min="1"
                        max="31"
                        value={reportForm.report_day_of_month}
                        onChange={(event) => {
                          setReportForm((current) => ({
                            ...current,
                            report_day_of_month: event.target.value,
                          }));
                        }}
                        placeholder="5"
                      />
                    </label>
                    <label className="clients-v2__field">
                      <span>Proxima fecha</span>
                      <input
                        type="date"
                        value={reportForm.next_report_at}
                        onChange={(event) => {
                          setReportForm((current) => ({
                            ...current,
                            next_report_at: event.target.value,
                          }));
                        }}
                      />
                    </label>
                  </div>

                  <label className="clients-v2__field">
                    <span>Zona horaria</span>
                    <input
                      type="text"
                      value={reportForm.report_timezone}
                      onChange={(event) => {
                        setReportForm((current) => ({
                          ...current,
                          report_timezone: event.target.value,
                        }));
                      }}
                      placeholder="America/Bogota"
                    />
                  </label>

                  <label className="clients-v2__checkbox-row">
                    <input
                      type="checkbox"
                      checked={reportForm.report_enabled}
                      onChange={(event) => {
                        setReportForm((current) => ({
                          ...current,
                          report_enabled: event.target.checked,
                        }));
                      }}
                    />
                    <span>Activar la ejecucion automatica del reporte</span>
                  </label>

                  {reportFeedback ? (
                    <div className="clients-v2__inline-feedback">
                      {reportFeedback}
                    </div>
                  ) : null}

                  <div className="clients-v2__form-actions">
                    <small className="clients-v2__subtle-note">
                      {clientsInReview} cuentas siguen en revision y {connectedChannels}{" "}
                      fuentes ya estan disponibles.
                    </small>
                    <button
                      type="button"
                      className="login-primary-button clients-v2__action-button"
                      onClick={() => {
                        void handleSaveReportSettings();
                      }}
                      disabled={!selectedClient || isSavingReport}
                    >
                      {isSavingReport ? "Guardando..." : "Guardar programacion"}
                    </button>
                  </div>
                </div>
              </article>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export function ReportsPage({ auth }: { auth: AuthActions }) {
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [reports, setReports] = useState<ReportHistoryRecord[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<number | null>(null);
  const [metaOverview, setMetaOverview] = useState<MetaOverviewRecord | null>(null);
  const [selectedReportAccountIds, setSelectedReportAccountIds] = useState<number[]>([]);
  const [reportSince, setReportSince] = useState(getDefaultReportSince());
  const [reportUntil, setReportUntil] = useState(getDefaultReportUntil());
  const [currentReport, setCurrentReport] = useState<ManualReportPreviewRecord | null>(null);
  const [isLoadingReports, setIsLoadingReports] = useState(true);
  const [isLoadingMeta, setIsLoadingMeta] = useState(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);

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

  const loadClientsForReports = async () => {
    const payload = await requestApi<ClientRecord[]>("/clients");
    setClients(payload);
    setSelectedClientId((current) => {
      if (current && payload.some((client) => client.id === current)) {
        return current;
      }
      return payload[0]?.id ?? null;
    });
  };

  const loadMetaOverviewForReports = async (clientId: number) => {
    setIsLoadingMeta(true);
    setReportError(null);

    try {
      const payload = await requestApi<MetaOverviewRecord>(`/clients/${clientId}/meta`);
      setMetaOverview(payload);
      setSelectedReportAccountIds(
        payload.ad_accounts
          .filter((account) => account.is_selected)
          .map((account) => account.id),
      );
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo cargar la integracion Meta del cliente.";
      setMetaOverview(null);
      setSelectedReportAccountIds([]);
      setReportError(message);
    } finally {
      setIsLoadingMeta(false);
    }
  };

  useEffect(() => {
    const loadInitialData = async () => {
      setIsLoadingReports(true);
      setReportError(null);

      try {
        await Promise.all([loadClientsForReports(), loadReports()]);
      } catch (requestError) {
        const message =
          requestError instanceof Error
            ? requestError.message
            : "No se pudo preparar la vista de reportes.";
        setReportError(message);
      } finally {
        setIsLoadingReports(false);
      }
    };

    void loadInitialData();
  }, []);

  useEffect(() => {
    if (selectedClientId) {
      void loadMetaOverviewForReports(selectedClientId);
    } else {
      setMetaOverview(null);
      setSelectedReportAccountIds([]);
    }
  }, [selectedClientId]);

  const selectedClient =
    clients.find((client) => client.id === selectedClientId) ?? null;
  const selectedReportAccounts = metaOverview
    ? metaOverview.ad_accounts.filter((account) =>
        selectedReportAccountIds.includes(account.id),
      )
    : [];
  const activeMetrics = currentReport?.metrics ?? {
    spend: 0,
    impressions: 0,
    reach: 0,
    clicks: 0,
    link_clicks: 0,
    ctr: 0,
    cpc: 0,
    cpm: 0,
    leads: 0,
    cost_per_lead: null,
    engagement_rate: 0,
  };
  const activeCurrency = currentReport?.currency ?? selectedReportAccounts[0]?.currency ?? "COP";
  const hybridTemplates = reportTemplates.filter(
    (template) => template.mode === "Hibrido",
  ).length;
  const automaticTemplates = reportTemplates.filter(
    (template) => template.mode === "Automatico",
  ).length;

  const handleToggleReportAccount = (accountId: number) => {
    setSelectedReportAccountIds((current) =>
      current.includes(accountId)
        ? current.filter((value) => value !== accountId)
        : [...current, accountId],
    );
  };

  const handleGenerateManualReport = async () => {
    if (!selectedClient) {
      return;
    }

    setIsGeneratingReport(true);
    setReportError(null);
    setReportFeedback(null);

    try {
      const payload = await requestApi<ManualReportPreviewRecord>("/reports/manual", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          client_id: selectedClient.id,
          since: reportSince,
          until: reportUntil,
          account_ids: selectedReportAccountIds,
          report_type: "monthly_executive",
        }),
      });
      setCurrentReport(payload);
      setReportFeedback("Reporte generado con datos reales de Meta Ads.");
      await loadReports();
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "No se pudo generar el reporte manual.";
      setReportError(message);
    } finally {
      setIsGeneratingReport(false);
    }
  };

  return (
    <div className="reports-v2">
      <section className="reports-v2__metrics">
        <article className="reports-v2__metric-card">
          <div className="reports-v2__metric-top">
            <div>
              <span>Inversion</span>
              <strong>{formatCurrency(activeMetrics.spend, activeCurrency)}</strong>
            </div>
            <div className="reports-v2__metric-icon">IN</div>
          </div>
          <small>periodo activo del reporte</small>
        </article>
        <article className="reports-v2__metric-card">
          <div className="reports-v2__metric-top">
            <div>
              <span>Leads</span>
              <strong>{formatNumber(activeMetrics.leads)}</strong>
            </div>
            <div className="reports-v2__metric-icon">LD</div>
          </div>
          <small>
            CPL {activeMetrics.cost_per_lead ? formatCurrency(activeMetrics.cost_per_lead, activeCurrency) : "sin datos"}
          </small>
        </article>
        <article className="reports-v2__metric-card">
          <div className="reports-v2__metric-top">
            <div>
              <span>CTR</span>
              <strong>{formatPercent(activeMetrics.ctr)}</strong>
            </div>
            <div className="reports-v2__metric-icon">CT</div>
          </div>
          <small>{formatNumber(activeMetrics.clicks)} clics registrados</small>
        </article>
        <article className="reports-v2__metric-card">
          <div className="reports-v2__metric-top">
            <div>
              <span>Cuentas</span>
              <strong>{selectedReportAccountIds.length}</strong>
            </div>
            <div className="reports-v2__metric-icon">AD</div>
          </div>
          <small>activas para esta generacion</small>
        </article>
      </section>

      <section className="reports-v2__content">
        <article className="reports-v2__generator-card">
          <div className="reports-v2__section-header">
            <div>
              <span>Generador</span>
              <h3>Reporte manual Meta Ads</h3>
            </div>
            <button
              type="button"
              className="dashboard-v2__ghost-button"
              onClick={() => {
                void Promise.all([loadClientsForReports(), loadReports()]);
              }}
              disabled={isLoadingReports}
            >
              {isLoadingReports ? "Actualizando..." : "Actualizar"}
            </button>
          </div>

          <div className="reports-v2__generator-grid">
            <label className="reports-v2__field">
              <span>Cliente</span>
              <select
                value={selectedClientId ?? ""}
                onChange={(event) => {
                  setSelectedClientId(Number(event.target.value));
                  setCurrentReport(null);
                }}
              >
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="reports-v2__field">
              <span>Desde</span>
              <input
                type="date"
                value={reportSince}
                onChange={(event) => {
                  setReportSince(event.target.value);
                }}
              />
            </label>
            <label className="reports-v2__field">
              <span>Hasta</span>
              <input
                type="date"
                value={reportUntil}
                onChange={(event) => {
                  setReportUntil(event.target.value);
                }}
              />
            </label>
          </div>

          <div className="reports-v2__account-panel">
            <div className="reports-v2__account-header">
              <div>
                <strong>Cuentas publicitarias</strong>
                <span>
                  {isLoadingMeta
                    ? "Cargando cuentas..."
                    : `${selectedReportAccountIds.length} seleccionadas`}
                </span>
              </div>
              <div className="reports-v2__account-actions">
                <button
                  type="button"
                  className="dashboard-v2__ghost-button"
                  onClick={() => {
                    setSelectedReportAccountIds(
                      metaOverview?.ad_accounts.map((account) => account.id) ?? [],
                    );
                  }}
                  disabled={!metaOverview?.ad_accounts.length}
                >
                  Todas
                </button>
                <button
                  type="button"
                  className="dashboard-v2__ghost-button"
                  onClick={() => {
                    setSelectedReportAccountIds([]);
                  }}
                  disabled={!metaOverview?.ad_accounts.length}
                >
                  Limpiar
                </button>
              </div>
            </div>

            <div className="reports-v2__account-list">
              {metaOverview?.ad_accounts.length ? (
                metaOverview.ad_accounts.map((account) => {
                  const isChecked = selectedReportAccountIds.includes(account.id);
                  return (
                    <label
                      key={account.id}
                      className={`reports-v2__account-item${
                        isChecked ? " is-selected" : ""
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {
                          handleToggleReportAccount(account.id);
                        }}
                      />
                      <div>
                        <strong>{account.name}</strong>
                        <span>
                          {account.currency ?? "N/A"} · {account.meta_account_ref ?? account.meta_account_id}
                        </span>
                      </div>
                    </label>
                  );
                })
              ) : (
                <div className="reports-v2__empty-state">
                  <strong>Sin cuentas disponibles</strong>
                  <span>Conecta Meta en Clientes y vuelve a esta pantalla.</span>
                </div>
              )}
            </div>
          </div>

          {reportFeedback ? (
            <div className="clients-v2__inline-feedback">{reportFeedback}</div>
          ) : null}
          {reportError ? (
            <div className="clients-v2__inline-feedback clients-v2__inline-feedback--error">
              {reportError}
            </div>
          ) : null}

          <div className="reports-v2__action-buttons">
            <button
              type="button"
              className="login-primary-button"
              onClick={() => {
                void handleGenerateManualReport();
              }}
              disabled={!selectedClient || isGeneratingReport || isLoadingMeta}
            >
              {isGeneratingReport ? "Generando..." : "Generar vista previa"}
            </button>
            <Link className="login-secondary-button" to="/clients">
              Gestionar clientes
            </Link>
          </div>
        </article>

        <article className="reports-v2__templates-card">
          <div className="reports-v2__section-header">
            <div>
              <span>Plantillas</span>
              <h3>Formatos base</h3>
            </div>
          </div>

          <div className="reports-v2__template-grid">
            {reportTemplates.map((template) => (
              <article key={template.name} className="reports-v2__template-card">
                <div className="reports-v2__template-top">
                  <strong>{template.name}</strong>
                  <span>{template.mode}</span>
                </div>
                <small>{template.format}</small>
                <p>{template.audience}</p>
              </article>
            ))}
          </div>

          <div className="reports-v2__status-box">
            <span>Stack preparado</span>
            <strong>
              {hybridTemplates} hibridas · {automaticTemplates} automaticas
            </strong>
          </div>
        </article>
      </section>

      <section className="reports-v2__bottom">
        <article className="reports-v2__preview-card">
          <div className="reports-v2__section-header">
            <div>
              <span>Vista previa</span>
              <h3>{currentReport ? currentReport.client_name : "Reporte generado"}</h3>
            </div>
            <small>
              {currentReport
                ? `${currentReport.period_start} / ${currentReport.period_end}`
                : "Esperando generacion"}
            </small>
          </div>

          {currentReport ? (
            <>
              <div className="reports-v2__preview-grid">
                <div>
                  <span>Alcance</span>
                  <strong>{formatNumber(currentReport.metrics.reach)}</strong>
                </div>
                <div>
                  <span>Impresiones</span>
                  <strong>{formatNumber(currentReport.metrics.impressions)}</strong>
                </div>
                <div>
                  <span>CPC</span>
                  <strong>{formatCurrency(currentReport.metrics.cpc, currentReport.currency)}</strong>
                </div>
                <div>
                  <span>CPM</span>
                  <strong>{formatCurrency(currentReport.metrics.cpm, currentReport.currency)}</strong>
                </div>
              </div>

              <div className="reports-v2__insight-list">
                {currentReport.insights.map((insight) => (
                  <div key={insight} className="reports-v2__insight-item">
                    {insight}
                  </div>
                ))}
              </div>

              <div className="reports-v2__breakdown-list">
                {currentReport.account_breakdown.map((account) => (
                  <article key={account.ad_account_id} className="reports-v2__breakdown-item">
                    <div>
                      <strong>{account.name}</strong>
                      <span>
                        {formatCurrency(account.metrics.spend, account.currency ?? currentReport.currency)} ·{" "}
                        {formatNumber(account.metrics.clicks)} clics · {formatNumber(account.metrics.leads)} leads
                      </span>
                    </div>
                    <small>{account.error ?? formatPercent(account.metrics.ctr)}</small>
                  </article>
                ))}
              </div>
            </>
          ) : (
            <div className="reports-v2__empty-state">
              <strong>Genera un reporte para ver el resumen ejecutivo.</strong>
              <span>
                La vista previa aparecera aqui con metricas, hallazgos y desglose por cuenta.
              </span>
            </div>
          )}
        </article>

        <article className="reports-v2__runs-card">
          <div className="reports-v2__section-header">
            <div>
              <span>Historial</span>
              <h3>Ultimas generaciones</h3>
            </div>
          </div>

          <div className="reports-v2__runs-list">
            {reports.length > 0 ? (
              reports.map((run) => (
                <article key={run.id} className="reports-v2__run-item">
                  <div>
                    <strong>{run.client_name}</strong>
                    <span>
                      {run.period_start} / {run.period_end}
                    </span>
                  </div>
                  <small>{formatCurrency(run.metrics.spend, run.currency)}</small>
                  <p>
                    {formatNumber(run.metrics.leads)} leads · {run.accounts_count} cuentas
                  </p>
                </article>
              ))
            ) : (
              reportRuns.map((run) => (
                <article key={run.client} className="reports-v2__run-item">
                  <div>
                    <strong>{run.client}</strong>
                    <span>{run.stage}</span>
                  </div>
                  <small>{run.due}</small>
                  <p>Owner: {run.owner}</p>
                </article>
              ))
            )}
          </div>

          <div className="reports-v2__map-list">
            {architectureLayers.slice(0, 3).map((item) => (
              <div key={item} className="reports-v2__map-item">
                {item}
              </div>
            ))}
          </div>
        </article>
      </section>
    </div>
  );
}
