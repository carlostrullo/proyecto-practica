import { useEffect, useState } from "react";
import type { KeycloakTokenParsed } from "keycloak-js";

import { keycloak } from "./lib/keycloak";

const navigationGroups = [
  {
    title: "Core",
    items: [
      { label: "Dashboard", hint: "DB", active: true },
      { label: "Reportes", hint: "RP" },
      { label: "Clientes", hint: "CL" },
      { label: "Integraciones", hint: "IN" },
    ],
  },
  {
    title: "Studio",
    items: [
      { label: "Automatizaciones", hint: "AT" },
      { label: "Insights", hint: "AI" },
      { label: "Entregas", hint: "DL" },
    ],
  },
];

const statCards = [
  { label: "Clientes activos", value: "12", delta: "+3 este mes" },
  { label: "Reportes listos", value: "28", delta: "8 pendientes de revision" },
  { label: "Tiempo promedio", value: "42 min", delta: "-61% vs flujo manual" },
  {
    label: "Flujos orquestados",
    value: "06",
    delta: "Keycloak, Kong y RabbitMQ activos",
  },
];

const workflowCards = [
  {
    title: "Reportes automaticos",
    description:
      "Extraccion de metricas, consolidacion de snapshots y salida profesional por cliente.",
    progress: "84%",
  },
  {
    title: "Revision premium",
    description:
      "Edicion manual asistida para insights, recomendaciones y narrativa ejecutiva.",
    progress: "61%",
  },
  {
    title: "Automatizacion de entrega",
    description:
      "Preparado para aprobar, exportar y notificar sin recargar la capa principal del backend.",
    progress: "73%",
  },
];

const reportQueue = [
  { name: "Dra. Alejandra", status: "Listo para aprobacion", progress: 88 },
  { name: "Clinica North", status: "Esperando notas manuales", progress: 54 },
  { name: "Growth Sprint", status: "Consolidando datos Meta", progress: 67 },
];

const architectureLayers = [
  "React para workspace visual y revision de reportes",
  "Keycloak para login y roles del equipo",
  "Kong como gateway de entrada",
  "FastAPI para logica, templates y APIs",
  "RabbitMQ para notificaciones y jobs pesados",
  "n8n para flujos de sincronizacion y entrega",
];

const infrastructureSignals = [
  { label: "Auth", value: "Realm altinea listo" },
  { label: "Gateway", value: "Proxy via Kong" },
  { label: "Broker", value: "RabbitMQ operativo" },
  { label: "API", value: "FastAPI protegida" },
];

type AuthState = "loading" | "ready" | "error";

type SessionClaims = KeycloakTokenParsed & {
  email?: string;
  name?: string;
  preferred_username?: string;
  realm_access?: {
    roles?: string[];
  };
};

function AppShellV2() {
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";
  const keycloakUrl = import.meta.env.VITE_KEYCLOAK_URL;
  const keycloakRealm = import.meta.env.VITE_KEYCLOAK_REALM;
  const keycloakClientId = import.meta.env.VITE_KEYCLOAK_CLIENT_ID;

  const [authState, setAuthState] = useState<AuthState>("loading");
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [sessionClaims, setSessionClaims] = useState<SessionClaims | null>(null);
  const [apiFeedback, setApiFeedback] = useState(
    "La API protegida esta lista para validar sesiones del workspace.",
  );
  const [isCallingApi, setIsCallingApi] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const bootAuth = async () => {
      try {
        const authenticated = await keycloak.init({
          onLoad: "check-sso",
          pkceMethod: "S256",
          checkLoginIframe: false,
        });

        if (cancelled) {
          return;
        }

        setIsAuthenticated(authenticated);
        setSessionClaims(
          (keycloak.tokenParsed as SessionClaims | undefined) ?? null,
        );
        setAuthState("ready");
      } catch (error) {
        if (cancelled) {
          return;
        }

        const message =
          error instanceof Error ? error.message : "Unknown Keycloak error";
        setApiFeedback(`No se pudo iniciar Keycloak: ${message}`);
        setAuthState("error");
      }
    };

    void bootAuth();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogin = async () => {
    await keycloak.login();
  };

  const handleLogout = async () => {
    await keycloak.logout({
      redirectUri: window.location.origin,
    });
  };

  const handleFetchSession = async () => {
    if (!keycloak.authenticated) {
      setApiFeedback("Inicia sesion primero para consultar /auth/me.");
      return;
    }

    setIsCallingApi(true);

    try {
      await keycloak.updateToken(60);

      const response = await fetch(`${apiBaseUrl}/auth/me`, {
        headers: {
          Authorization: `Bearer ${keycloak.token ?? ""}`,
        },
      });
      const payload = (await response.json()) as {
        detail?: string;
        full_name?: string | null;
        username?: string | null;
        email?: string | null;
        sub?: string;
        roles?: string[];
      };

      if (!response.ok) {
        throw new Error(payload.detail ?? "No se pudo consultar la sesion.");
      }

      const identity =
        payload.full_name ?? payload.username ?? payload.email ?? payload.sub;
      const roles = payload.roles?.length ? payload.roles.join(", ") : "sin roles";
      setApiFeedback(`Sesion validada para ${identity}. Roles activos: ${roles}.`);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Error consultando la API";
      setApiFeedback(message);
    } finally {
      setIsCallingApi(false);
    }
  };

  const sessionStatus =
    authState === "loading"
      ? "Conectando"
      : authState === "error"
        ? "Error"
        : isAuthenticated
          ? "Activa"
          : "Invitado";

  const primaryIdentity =
    sessionClaims?.name ??
    sessionClaims?.preferred_username ??
    sessionClaims?.email ??
    "Equipo Altinea";

  const currentRoles = sessionClaims?.realm_access?.roles ?? [];

  return (
    <div className="dashboard-shell">
      <div className="ambient ambient-left" />
      <div className="ambient ambient-right" />
      <div className="ambient ambient-bottom" />

      <div className="dashboard-layout">
        <aside className="sidebar glass-panel">
          <div className="brand-block">
            <div className="brand-mark">
              <span className="brand-mark__slash" />
              <span className="brand-mark__core" />
            </div>

            <div className="brand-copy">
              <strong>ALTINEA</strong>
              <span>Growth Partner</span>
            </div>
          </div>

          <p className="sidebar-copy">
            Reporting studio con autenticacion, automatizacion y una base visual
            lista para escalar a nivel profesional.
          </p>

          {navigationGroups.map((group) => (
            <section key={group.title} className="nav-group">
              <span className="nav-group__title">{group.title}</span>

              <div className="nav-list">
                {group.items.map((item) => (
                  <button
                    key={item.label}
                    className={`nav-item${item.active ? " is-active" : ""}`}
                    type="button"
                  >
                    <span className="nav-item__hint">{item.hint}</span>
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </section>
          ))}

          <div className="sidebar-card">
            <span className="sidebar-card__eyebrow">Infra live</span>
            <strong>Core de microservicios operativo</strong>
            <p>
              Keycloak, Kong, RabbitMQ y FastAPI ya viven en el mismo flujo de
              trabajo.
            </p>
          </div>
        </aside>

        <main className="main-stage">
          <header className="topbar glass-panel">
            <div>
              <span className="topbar__eyebrow">Workspace / Dashboard</span>
              <h1>Altinea Growth Partner Reporting Studio</h1>
            </div>

            <div className="topbar__meta">
              <div className="topbar-chip">
                <span>API</span>
                <strong>{apiBaseUrl}</strong>
              </div>
              <div className={`status-chip status-${sessionStatus.toLowerCase()}`}>
                <span>Sesion</span>
                <strong>{sessionStatus}</strong>
              </div>
            </div>
          </header>

          <section className="hero-grid">
            <article className="hero-card glass-panel">
              <div className="hero-card__content">
                <span className="hero-card__eyebrow">Dashboard overview</span>
                <h2>
                  Una capa visual con look premium para operar reportes manuales
                  y automaticos.
                </h2>
                <p>
                  Inspirado en dashboards de glassmorphism, pero aterrizado a la
                  identidad de Altinea: negro profundo, violetas electricos y un
                  acento fucsia para momentos de foco.
                </p>

                <div className="hero-card__chips">
                  <span>Keycloak</span>
                  <span>Kong Gateway</span>
                  <span>RabbitMQ</span>
                  <span>Manual review</span>
                </div>
              </div>

              <div className="hero-card__visual">
                <div className="hero-score">
                  <span>Tiempo recuperado</span>
                  <strong>61%</strong>
                  <small>comparado con el proceso manual actual</small>
                </div>

                <svg
                  className="hero-chart"
                  viewBox="0 0 320 180"
                  aria-hidden="true"
                  focusable="false"
                >
                  <defs>
                    <linearGradient id="altinea-chart-line" x1="0%" x2="100%">
                      <stop offset="0%" stopColor="#8F00FF" />
                      <stop offset="100%" stopColor="#FB4AFF" />
                    </linearGradient>
                    <linearGradient
                      id="altinea-chart-fill"
                      x1="0%"
                      x2="0%"
                      y1="0%"
                      y2="100%"
                    >
                      <stop offset="0%" stopColor="rgba(251, 74, 255, 0.35)" />
                      <stop offset="100%" stopColor="rgba(251, 74, 255, 0)" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M12 150 L52 120 L92 126 L132 96 L172 104 L212 72 L252 80 L292 34 L292 168 L12 168 Z"
                    fill="url(#altinea-chart-fill)"
                  />
                  <path
                    d="M12 150 L52 120 L92 126 L132 96 L172 104 L212 72 L252 80 L292 34"
                    fill="none"
                    stroke="url(#altinea-chart-line)"
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </article>

            <article className="hero-side-card glass-panel">
              <span className="hero-side-card__eyebrow">Keycloak access</span>
              <h3>Control de acceso del equipo</h3>
              <p>
                El login real ya funciona. Desde aqui puedes autenticarte, cerrar
                sesion o verificar la identidad del usuario contra la API.
              </p>

              <div className="hero-side-card__stack">
                <div>
                  <span>Auth server</span>
                  <strong>{keycloakUrl}</strong>
                </div>
                <div>
                  <span>Realm / client</span>
                  <strong>
                    {keycloakRealm} / {keycloakClientId}
                  </strong>
                </div>
              </div>
            </article>
          </section>

          <section className="stats-grid">
            {statCards.map((card) => (
              <article key={card.label} className="stat-card glass-panel">
                <span>{card.label}</span>
                <strong>{card.value}</strong>
                <small>{card.delta}</small>
              </article>
            ))}
          </section>

          <section className="workspace-grid">
            <article className="wide-panel glass-panel">
              <div className="panel-heading">
                <div>
                  <span className="panel-heading__eyebrow">Product lanes</span>
                  <h3>Flujos de trabajo priorizados</h3>
                </div>
                <span className="panel-heading__badge">MVP + operacion manual</span>
              </div>

              <div className="workflow-grid">
                {workflowCards.map((item) => (
                  <article key={item.title} className="workflow-card">
                    <span>{item.title}</span>
                    <p>{item.description}</p>
                    <div className="workflow-card__footer">
                      <small>Madurez actual</small>
                      <strong>{item.progress}</strong>
                    </div>
                  </article>
                ))}
              </div>
            </article>

            <aside className="auth-panel glass-panel">
              <div className="panel-heading">
                <div>
                  <span className="panel-heading__eyebrow">Live session</span>
                  <h3>{primaryIdentity}</h3>
                </div>
                <span className={`pill pill-${sessionStatus.toLowerCase()}`}>
                  {sessionStatus}
                </span>
              </div>

              <p className="auth-panel__copy">
                {sessionClaims?.email ??
                  "Inicia sesion con uno de los usuarios demo para validar el flujo real del dashboard."}
              </p>

              <div className="auth-panel__credentials">
                <span>Usuarios demo</span>
                <strong>admin.altinea / Admin123!</strong>
                <strong>analyst.altinea / Analyst123!</strong>
              </div>

              <div className="button-row">
                {isAuthenticated ? (
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => {
                      void handleLogout();
                    }}
                  >
                    Cerrar sesion
                  </button>
                ) : (
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => {
                      void handleLogin();
                    }}
                  >
                    Entrar con Keycloak
                  </button>
                )}

                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => {
                    void handleFetchSession();
                  }}
                  disabled={!isAuthenticated || isCallingApi}
                >
                  {isCallingApi ? "Consultando..." : "Validar /auth/me"}
                </button>
              </div>

              <div className="feedback-card">
                <span>Estado de la API protegida</span>
                <strong>{apiFeedback}</strong>
              </div>

              <div className="role-row">
                {(currentRoles.length ? currentRoles : ["guest"]).map((role) => (
                  <span key={role} className="role-chip">
                    {role}
                  </span>
                ))}
              </div>
            </aside>
          </section>

          <section className="bottom-grid">
            <article className="info-panel glass-panel">
              <div className="panel-heading">
                <div>
                  <span className="panel-heading__eyebrow">Execution map</span>
                  <h3>Camino tecnico del request al reporte</h3>
                </div>
              </div>

              <ol className="architecture-list">
                {architectureLayers.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ol>
            </article>

            <article className="queue-panel glass-panel">
              <div className="panel-heading">
                <div>
                  <span className="panel-heading__eyebrow">Manual review</span>
                  <h3>Cola de informes</h3>
                </div>
              </div>

              <div className="queue-list">
                {reportQueue.map((item) => (
                  <article key={item.name} className="queue-item">
                    <div className="queue-item__top">
                      <strong>{item.name}</strong>
                      <span>{item.progress}%</span>
                    </div>
                    <small>{item.status}</small>
                    <div className="progress-bar">
                      <span style={{ width: `${item.progress}%` }} />
                    </div>
                  </article>
                ))}
              </div>
            </article>

            <article className="signal-panel glass-panel">
              <div className="panel-heading">
                <div>
                  <span className="panel-heading__eyebrow">System state</span>
                  <h3>Senales de infraestructura</h3>
                </div>
              </div>

              <div className="signal-grid">
                {infrastructureSignals.map((signal) => (
                  <article key={signal.label} className="signal-card">
                    <span>{signal.label}</span>
                    <strong>{signal.value}</strong>
                  </article>
                ))}
              </div>
            </article>
          </section>
        </main>
      </div>
    </div>
  );
}

export default AppShellV2;
