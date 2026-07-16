import { useEffect, useState } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
} from "react-router-dom";

import { keycloak } from "./lib/keycloak";
import { LeadsPage } from "./studio/LeadsPage";
import { LoginPage, WelcomePage } from "./studio/PublicPages";
import { ReportsPage } from "./studio/ReportsPage";
import { ProtectedRoute, StudioLayout } from "./studio/StudioLayout";
import { ClientsPage, DashboardPage } from "./studio/StudioPages";
import type { AuthActions, AuthState, SessionClaims } from "./studio/types";


function AppStudio() {
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";
  const keycloakUrl = import.meta.env.VITE_KEYCLOAK_URL;
  const keycloakRealm = import.meta.env.VITE_KEYCLOAK_REALM;
  const keycloakClientId = import.meta.env.VITE_KEYCLOAK_CLIENT_ID;

  const [authState, setAuthState] = useState<AuthState>("loading");
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [sessionClaims, setSessionClaims] = useState<SessionClaims | null>(null);
  const [apiFeedback, setApiFeedback] = useState(
    "Tu acceso seguro esta listo para validar la sesion.",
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
          error instanceof Error ? error.message : "Error de autenticacion";
        setApiFeedback(`No se pudo iniciar la sesion segura: ${message}`);
        setAuthState("error");
      }
    };

    void bootAuth();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogin = async (targetPath = "/dashboard") => {
    await keycloak.login({
      redirectUri: `${window.location.origin}${targetPath}`,
    });
  };

  const handleLogout = async (targetPath = "/") => {
    await keycloak.logout({
      redirectUri: `${window.location.origin}${targetPath}`,
    });
  };

  const getAccessToken = async (minValidity = 60) => {
    if (!keycloak.authenticated) {
      return null;
    }

    await keycloak.updateToken(minValidity);
    return keycloak.token ?? null;
  };

  const handleFetchSession = async () => {
    if (!keycloak.authenticated) {
      setApiFeedback("Inicia sesion primero para validar tu acceso.");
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
        throw new Error(payload.detail ?? "No se pudo validar la sesion.");
      }

      const identity =
        payload.full_name ?? payload.username ?? payload.email ?? payload.sub;
      const roles = payload.roles?.length ? payload.roles.join(", ") : "sin roles";
      setApiFeedback(`Sesion validada para ${identity}. Roles activos: ${roles}.`);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Error validando la sesion";
      setApiFeedback(message);
    } finally {
      setIsCallingApi(false);
    }
  };

  const currentRoles = sessionClaims?.realm_access?.roles ?? [];
  const primaryIdentity =
    sessionClaims?.name ??
    sessionClaims?.preferred_username ??
    sessionClaims?.email ??
    "Equipo Altinea";
  const sessionStatusLabel =
    authState === "loading"
      ? "Conectando"
      : authState === "error"
        ? "Error"
        : isAuthenticated
          ? "Activa"
          : "Invitado";

  const auth: AuthActions = {
    apiFeedback,
    apiBaseUrl,
    authState,
    currentRoles,
    getAccessToken,
    handleFetchSession,
    handleLogin,
    handleLogout,
    isAuthenticated,
    isCallingApi,
    keycloakClientId,
    keycloakRealm,
    keycloakUrl,
    primaryIdentity,
    sessionEmail: sessionClaims?.email ?? null,
    sessionStatusLabel,
  };

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<WelcomePage auth={auth} />} />
        <Route path="/login" element={<LoginPage auth={auth} />} />
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute auth={auth}>
              <StudioLayout auth={auth}>
                <DashboardPage auth={auth} />
              </StudioLayout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/clients"
          element={
            <ProtectedRoute auth={auth}>
              <StudioLayout auth={auth}>
                <ClientsPage auth={auth} />
              </StudioLayout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/leads"
          element={
            <ProtectedRoute auth={auth}>
              <StudioLayout auth={auth}>
                <LeadsPage auth={auth} />
              </StudioLayout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports"
          element={
            <ProtectedRoute auth={auth}>
              <StudioLayout auth={auth}>
                <ReportsPage auth={auth} />
              </StudioLayout>
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default AppStudio;
