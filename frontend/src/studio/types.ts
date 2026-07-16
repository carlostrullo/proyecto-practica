import type { KeycloakTokenParsed } from "keycloak-js";

export type AuthState = "loading" | "ready" | "error";

export type SessionClaims = KeycloakTokenParsed & {
  email?: string;
  name?: string;
  preferred_username?: string;
  realm_access?: {
    roles?: string[];
  };
};

export type AuthActions = {
  apiFeedback: string;
  apiBaseUrl: string;
  authState: AuthState;
  currentRoles: string[];
  isAuthenticated: boolean;
  isCallingApi: boolean;
  keycloakRealm: string;
  keycloakClientId: string;
  keycloakUrl: string;
  primaryIdentity: string;
  sessionEmail: string | null;
  sessionStatusLabel: string;
  getAccessToken: (minValidity?: number) => Promise<string | null>;
  handleFetchSession: () => Promise<void>;
  handleLogin: (targetPath?: string) => Promise<void>;
  handleLogout: (targetPath?: string) => Promise<void>;
};
