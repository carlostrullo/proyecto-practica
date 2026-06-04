import { useEffect, useState } from "react";
import type { KeycloakTokenParsed } from "keycloak-js";

import { keycloak } from "./lib/keycloak";

const workstreams = [
  {
    title: "Reportes automaticos",
    description:
      "Pipeline para captar metricas, consolidar snapshots y dejar listos los entregables por cliente.",
  },
  {
    title: "Reportes manuales",
    description:
      "Ingreso seguro para analistas que necesitan editar narrativa, completar contexto y aprobar el informe final.",
  },
  {
    title: "Flujos con n8n y colas",
    description:
      "Orquestacion para sincronizar fuentes, disparar tareas y entregar notificaciones sin cargar la API principal.",
  },
];

const architectureLayers = [
  "React para workspace visual y revision de reportes",
  "Keycloak para login, roles y sesion centralizada",
  "Kong como punto de entrada para la API",
  "FastAPI para negocio, templates y reglas de reporte",
  "RabbitMQ para trabajos pesados y notificaciones",
  "n8n para automatizaciones externas y aprobaciones",
];

const platformSignals = [
  {
    label: "Auth",
    value: "Keycloak realm altinea",
  },
  {
    label: "Gateway",
    value: "Kong proxy on localhost:8000",
  },
  {
    label: "Broker",
    value: "RabbitMQ for jobs and notifications",
  },
  {
    label: "Orchestrator",
    value: "n8n for sync and delivery flows",
  },
];

type AuthState = "loading" | "ready" | "error";

type SessionClaims = KeycloakTokenParsed & {
  email?: string;
  name?: string;
  preferred_username?: string;
};

function AppShell() {
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";
  const keycloakUrl = import.meta.env.VITE_KEYCLOAK_URL;
  const keycloakRealm = import.meta.env.VITE_KEYCLOAK_REALM;
  const keycloakClientId = import.meta.env.VITE_KEYCLOAK_CLIENT_ID;

  const [authState, setAuthState] = useState<AuthState>("loading");
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [sessionClaims, setSessionClaims] = useState<SessionClaims | null>(null);
  const [apiFeedback, setApiFeedback] = useState(
    "La API protegida esta lista para consultar la sesion cuando entres con Keycloak.",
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
      setApiFeedback(`Sesion validada para ${identity}. Roles: ${roles}.`);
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
      ? "Conectando con Keycloak"
      : authState === "error"
        ? "Error de autenticacion"
        : isAuthenticated
          ? "Sesion activa"
          : "Sin sesion";

  const primaryIdentity =
    sessionClaims?.name ??
    sessionClaims?.preferred_username ??
    sessionClaims?.email ??
    "Workspace sin autenticar";

  return (
    <div className="page-shell">
      <div className="page-glow page-glow-left" />
      <div className="page-glow page-glow-right" />

      <header className="hero">
        <div className="hero-copy">
          <span className="eyebrow">Altinea Reporting Studio</span>
          <h1>
            Una base visual para producir reportes automaticos y manuales con
            control de acceso real.
          </h1>
          <p className="lead">
            Este scaffold ya separa autenticacion, gateway, API, colas y
            orquestacion para que el sistema pueda crecer hacia una plataforma de
            reportes profesional.
          </p>

          <div className="chip-row">
            <span>React</span>
            <span>Keycloak</span>
            <span>Kong</span>
            <span>FastAPI</span>
            <span>RabbitMQ</span>
            <span>n8n</span>
          </div>

          <div className="details-list">
            <div>
              <span>API via gateway</span>
              <strong>{apiBaseUrl}</strong>
            </div>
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
        </div>

        <aside className="login-panel">
          <div className="status-pill">{sessionStatus}</div>
          <h2>Ingreso del equipo con Keycloak</h2>

          <p className="helper">
            Usa uno de los usuarios demo del realm importado para validar acceso
            manual a la herramienta y probar la API protegida.
          </p>

          <div className="session-card">
            <span>Sesion actual</span>
            <strong>{primaryIdentity}</strong>
            <small>
              {sessionClaims?.email ?? "Inicia sesion para ver datos del usuario"}
            </small>
          </div>

          <div className="credentials-card">
            <span>Usuarios demo</span>
            <strong>admin.altinea / Admin123!</strong>
            <strong>analyst.altinea / Analyst123!</strong>
          </div>

          <div className="action-row">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => {
                  void handleLogout();
                }}
              >
                Cerrar sesion
              </button>
            ) : (
              <button
                type="button"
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
              {isCallingApi ? "Consultando..." : "Probar /auth/me"}
            </button>
          </div>

          <div className="api-note">
            <span>Estado de la API protegida</span>
            <strong>{apiFeedback}</strong>
          </div>
        </aside>
      </header>

      <main className="content-grid">
        <section className="panel">
          <div className="section-head">
            <span className="panel-label">Capacidades</span>
            <h3>Como se reparte el producto</h3>
          </div>

          <div className="card-grid">
            {workstreams.map((item) => (
              <article key={item.title} className="feature-card">
                <h4>{item.title}</h4>
                <p>{item.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="section-head">
            <span className="panel-label">Arquitectura</span>
            <h3>Camino recomendado del request al reporte</h3>
          </div>

          <ol className="timeline">
            {architectureLayers.map((stage) => (
              <li key={stage}>{stage}</li>
            ))}
          </ol>
        </section>

        <section className="panel panel-wide">
          <div className="section-head">
            <span className="panel-label">Servicios base</span>
            <h3>Infra preparada para nube y operacion continua</h3>
          </div>

          <div className="signals-grid">
            {platformSignals.map((signal) => (
              <article key={signal.label} className="signal-card">
                <span>{signal.label}</span>
                <strong>{signal.value}</strong>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

export default AppShell;
