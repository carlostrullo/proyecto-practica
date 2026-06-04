import { useEffect, useRef } from "react";
import { Link, Navigate } from "react-router-dom";

import {
  homeFaqs,
  homeFooterGroups,
  homeHighlightsExpanded,
  homeModes,
  homeRoleCards,
  homeTrustSignals,
  landingWorkflow,
  showcaseStats,
  welcomeCapabilities,
} from "./data";
import type { AuthActions } from "./types";

function GraphicFrame({
  src,
  alt,
  tone = "default",
}: {
  src: string;
  alt: string;
  tone?: "default" | "soft";
}) {
  return (
    <figure className={`home-graphic-frame home-graphic-frame--${tone}`}>
      <img src={src} alt={alt} loading="lazy" />
    </figure>
  );
}

export function WelcomePage({ auth }: { auth: AuthActions }) {
  return (
    <div className="home-shell">
      <header className="home-topbar">
        <img
          className="home-topbar__logo"
          src="/Logo_Altinea.png"
          alt="Altinea Growth Partner"
        />

        <nav className="home-topbar__nav">
          <a className="home-topbar__link" href="#beneficios">
            Beneficios
          </a>
          <a className="home-topbar__link" href="#roles">
            Equipo
          </a>
          <a className="home-topbar__link" href="#modalidades">
            Modalidades
          </a>
          <a className="home-topbar__link" href="#proceso">
            Proceso
          </a>
          <a className="home-topbar__link" href="#faq">
            FAQ
          </a>
          {auth.isAuthenticated ? (
            <Link className="home-topbar__cta" to="/dashboard">
              Ir al panel
            </Link>
          ) : (
            <button
              type="button"
              className="home-topbar__cta"
              onClick={() => {
                void auth.handleLogin("/dashboard");
              }}
            >
              Ingresar
            </button>
          )}
        </nav>
      </header>

      <section className="home-hero">
        <div className="home-hero__copy">
          <span className="home-eyebrow">Reporting para agencias</span>
          <h1>Reportes de pauta listos para presentar.</h1>
          <p>
            Automatiza la base del informe, revisa lo importante y entrega una
            lectura mas clara para cada cliente.
          </p>

          <div className="home-proof-list">
            <span>Menos trabajo manual</span>
            <span>Mas claridad</span>
            <span>Entrega profesional</span>
          </div>

          <div className="home-hero__actions">
            <button
              type="button"
              className="home-primary-button"
              onClick={() => {
                void auth.handleLogin("/dashboard");
              }}
            >
              Ingresar a la plataforma
            </button>
            <a className="home-secondary-button" href="#modalidades">
              Ver modalidades
            </a>
          </div>

          <div className="home-stat-grid">
            {showcaseStats.map((item) => (
              <article key={item.label} className="home-stat-card">
                <span>{item.label}</span>
                <strong>{item.value}</strong>
                <small>{item.note}</small>
              </article>
            ))}
          </div>
        </div>

        <GraphicFrame
          src="/landing/graphics/home-hero-mockup.png"
          alt="Vista general de Altinea con dashboard, analitica y reporte ejecutivo"
        />
      </section>

      <section className="home-trust-strip">
        <span className="home-eyebrow">Pensado para equipos que reportan cada semana</span>
        <div className="home-trust-strip__grid">
          {homeTrustSignals.map((item) => (
            <div key={item} className="home-trust-chip">
              {item}
            </div>
          ))}
        </div>
      </section>

      <section className="home-section" id="beneficios">
        <div className="home-section-heading">
          <span className="home-eyebrow">Producto</span>
          <h2>La operacion se ordena desde la primera entrega.</h2>
          <p>
            Centraliza clientes, periodos, hallazgos y salida final en una sola
            experiencia visual.
          </p>
        </div>

        <div className="home-product-split">
          <GraphicFrame
            src="/landing/graphics/home-product-overview.png"
            alt="Vista del flujo de reporting de Altinea con clientes, estado y metricas"
            tone="soft"
          />

          <div className="home-product-split__list">
            {welcomeCapabilities.map((item) => (
              <article key={item.title} className="home-feature-card">
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="home-section" id="roles">
        <div className="home-section-heading">
          <span className="home-eyebrow">Equipo</span>
          <h2>Pensado para cada rol que toca el reporte.</h2>
          <p>
            Direccion, operacion y cuentas pueden trabajar sobre el mismo flujo
            sin perder contexto.
          </p>
        </div>

        <div className="home-role-grid">
          {homeRoleCards.map((item) => (
            <article key={item.title} className="home-role-card">
              <span className="home-role-card__eyebrow">Caso de uso</span>
              <strong>{item.title}</strong>
              <p>{item.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="home-section">
        <div className="home-section-heading">
          <span className="home-eyebrow">Highlights</span>
          <h2>Mas claridad para el cliente. Menos friccion para el equipo.</h2>
          <p>
            Lo esencial para que la operacion se vea mejor por dentro y por
            fuera.
          </p>
        </div>

        <div className="home-highlight-grid">
          {homeHighlightsExpanded.map((item) => (
            <article key={item.title} className="home-highlight-card">
              <strong>{item.title}</strong>
              <p>{item.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="home-section" id="modalidades">
        <div className="home-section-heading">
          <span className="home-eyebrow">Modalidades</span>
          <h2>Tres formas de operar el mismo reporte.</h2>
          <p>
            Elige el nivel de intervencion segun el tipo de cuenta y la carga
            operativa del equipo.
          </p>
        </div>

        <div className="home-mode-grid">
          {homeModes.map((item) => (
            <article key={item.title} className="home-mode-card">
              <div className="home-mode-card__header">
                <strong>{item.title}</strong>
                <span>{item.badge}</span>
              </div>
              <p>{item.description}</p>
              <ul>
                {item.items.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
              <small>{item.cta}</small>
            </article>
          ))}
        </div>
      </section>

      <section className="home-section" id="proceso">
        <div className="home-section-heading">
          <span className="home-eyebrow">Proceso</span>
          <h2>Captura, revisa y entrega.</h2>
          <p>
            Una secuencia simple para sostener calidad y velocidad en cada
            cuenta del portafolio.
          </p>
        </div>

        <div className="home-workflow">
          {landingWorkflow.map((item) => (
            <article key={item.step} className="home-step-card">
              <span>{item.step}</span>
              <strong>{item.title}</strong>
              <p>{item.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="home-section" id="faq">
        <div className="home-section-heading">
          <span className="home-eyebrow">Preguntas frecuentes</span>
          <h2>Respuestas antes de entrar a la plataforma.</h2>
        </div>

        <div className="home-faq-list">
          {homeFaqs.map((item) => (
            <article key={item.question} className="home-faq-item">
              <strong>{item.question}</strong>
              <p>{item.answer}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="home-cta">
        <div>
          <span className="home-eyebrow">Acceso privado</span>
          <h2>Todo el reporting en un solo lugar.</h2>
          <p>
            Accede a la plataforma para operar clientes, reportes y revisiones.
          </p>
        </div>
        {auth.isAuthenticated ? (
          <Link className="home-primary-button" to="/dashboard">
            Abrir dashboard
          </Link>
        ) : (
          <button
            type="button"
            className="home-primary-button"
            onClick={() => {
              void auth.handleLogin("/dashboard");
            }}
          >
            Ingresar a la plataforma
          </button>
        )}
      </section>

      <footer className="home-footer">
        <img
          className="home-footer__logo"
          src="/Logo_Altinea.png"
          alt="Altinea Growth Partner"
        />

        <div className="home-footer__grid">
          {homeFooterGroups.map((group) => (
            <div key={group.title} className="home-footer__column">
              <strong>{group.title}</strong>
              <div>
                {group.items.map((item) => (
                  <span key={item}>{item}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </footer>
    </div>
  );
}

export function LoginPage({ auth }: { auth: AuthActions }) {
  const hasTriggeredRef = useRef(false);

  useEffect(() => {
    if (auth.authState !== "ready" || auth.isAuthenticated || hasTriggeredRef.current) {
      return;
    }

    hasTriggeredRef.current = true;
    void auth.handleLogin("/dashboard");
  }, [auth.authState, auth.handleLogin, auth.isAuthenticated]);

  if (auth.isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="login-shell">
      <header className="login-header">
        <Link className="login-header__brand" to="/">
          <img
            className="login-header__logo"
            src="/Logo_Altinea.png"
            alt="Altinea Growth Partner"
          />
        </Link>
        <span className="login-header__tag">Acceso privado</span>
      </header>

      <main className="login-main">
        <section className="login-single-card">
          <span className="home-eyebrow">Acceso seguro</span>
          <h1>Redirigiendo al inicio de sesion.</h1>
          <p>
            Te estamos llevando al flujo seguro de acceso para continuar en la
            plataforma.
          </p>

          <div className="login-actions">
            <button
              type="button"
              className="login-primary-button"
              onClick={() => {
                hasTriggeredRef.current = true;
                void auth.handleLogin("/dashboard");
              }}
              disabled={auth.authState === "loading"}
            >
              Continuar
            </button>

            <Link className="login-secondary-button login-secondary-button--link" to="/">
              Volver al inicio
            </Link>
          </div>

          <div className="login-feedback">
            <span>Estado de acceso</span>
            <strong>{auth.apiFeedback}</strong>
          </div>
        </section>
      </main>
    </div>
  );
}
