import { Navigate, NavLink, useLocation } from "react-router-dom";

import type { AuthActions } from "./types";


export function ProtectedRoute({
  auth,
  children,
}: {
  auth: AuthActions;
  children: React.ReactNode;
}) {
  if (auth.authState === "loading") {
    return (
      <div className="route-splash">
        <img
          className="route-splash__logo"
          src="/Logo_Altinea.png"
          alt="Altinea Growth Partner"
        />
        <span>Preparando el workspace de Altinea...</span>
      </div>
    );
  }

  if (!auth.isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

export function StudioLayout({
  auth,
  children,
}: {
  auth: AuthActions;
  children: React.ReactNode;
}) {
  const location = useLocation();
  const isWorkspaceLight = ["/dashboard", "/clients", "/leads", "/reports"].includes(
    location.pathname,
  );

  const routeTitles: Record<string, { eyebrow: string; title: string; copy: string }> = {
    "/dashboard": {
      eyebrow: "Altinea / Dashboard",
      title: "Dashboard",
      copy: "Operacion, seguimiento y ritmo de entrega.",
    },
    "/clients": {
      eyebrow: "Altinea / Clientes",
      title: "Clientes",
      copy: "Cuentas, responsables y ritmo de entrega.",
    },
    "/reports": {
      eyebrow: "Altinea / Reportes",
      title: "Reportes",
      copy: "Plantillas, corridas y edicion final.",
    },
    "/leads": {
      eyebrow: "Altinea / Precalificacion",
      title: "Leads",
      copy: "Intake comercial, scoring y alertas internas.",
    },
  };

  const current = routeTitles[location.pathname] ?? routeTitles["/dashboard"];

  return (
    <div className={`studio-shell${isWorkspaceLight ? " studio-shell--light" : ""}`}>
      <div className="ambient ambient-left" />
      <div className="ambient ambient-right" />
      <div className="ambient ambient-bottom" />

      <div className="studio-layout">
        <aside
          className={`studio-sidebar glass-panel${
            isWorkspaceLight ? " studio-sidebar--light" : ""
          }`}
        >
          <div className="brand-lockup">
            {isWorkspaceLight ? (
              <div className="brand-lockup--light">
                <img
                  className="brand-lockup__mark"
                  src="/Logo_Altinea.png"
                  alt="Altinea Growth Partner"
                />
                <div className="brand-lockup__meta">
                  <strong>Altinea</strong>
                  <span>Growth Partner</span>
                </div>
              </div>
            ) : (
              <img
                className="brand-lockup__logo"
                src="/Logo_Altinea.png"
                alt="Altinea Growth Partner"
              />
            )}
          </div>

          <p className="studio-sidebar__copy">
            Reportes y precalificacion comercial para clientes de Altinea.
          </p>

          <nav className="studio-nav">
            <span className="studio-nav__title">Workspace</span>
            <NavLink
              className={({ isActive }) =>
                `studio-nav__item${isActive ? " is-active" : ""}`
              }
              to="/dashboard"
            >
              <span>DB</span>
              Dashboard
            </NavLink>
            <NavLink
              className={({ isActive }) =>
                `studio-nav__item${isActive ? " is-active" : ""}`
              }
              to="/clients"
            >
              <span>CL</span>
              Clientes
            </NavLink>
            <NavLink
              className={({ isActive }) =>
                `studio-nav__item${isActive ? " is-active" : ""}`
              }
              to="/reports"
            >
              <span>RP</span>
              Reportes
            </NavLink>
            <NavLink
              className={({ isActive }) =>
                `studio-nav__item${isActive ? " is-active" : ""}`
              }
              to="/leads"
            >
              <span>LD</span>
              Leads
            </NavLink>
          </nav>

          <div className="studio-sidebar__card">
            <span className="card-eyebrow">Sesion</span>
            <strong>{auth.primaryIdentity}</strong>
            <small>{auth.sessionEmail ?? "Acceso seguro"}</small>
            <div className="role-row">
              {(auth.currentRoles.length ? auth.currentRoles : ["guest"]).map((role) => (
                <span key={role} className="role-chip">
                  {role}
                </span>
              ))}
            </div>
            <button
              type="button"
              className="secondary-button secondary-button--full"
              onClick={() => {
                void auth.handleLogout("/");
              }}
            >
              Salir
            </button>
          </div>
        </aside>

        <main className="studio-main">
          <header
            className={`studio-topbar glass-panel${
              isWorkspaceLight ? " studio-topbar--light" : ""
            }`}
          >
            <div>
              <span className="topbar-eyebrow">{current.eyebrow}</span>
              <h1>{current.title}</h1>
              <p>{current.copy}</p>
            </div>

            <div className="studio-topbar__meta">
              <div className="meta-chip">
                <span>Servicio</span>
                <strong>Reportes activos</strong>
              </div>
              <div className={`meta-chip meta-chip--${auth.sessionStatusLabel.toLowerCase()}`}>
                <span>Sesion</span>
                <strong>{auth.sessionStatusLabel}</strong>
              </div>
            </div>
          </header>

          {children}
        </main>
      </div>
    </div>
  );
}
