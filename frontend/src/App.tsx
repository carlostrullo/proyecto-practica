const workstreams = [
  {
    title: "Reportes automáticos",
    description:
      "Flujo para extraer métricas, estructurar insights y producir entregables consistentes por cliente.",
  },
  {
    title: "Reportes manuales",
    description:
      "Espacio para entrar con usuario y contraseña, completar notas, validar KPIs y cerrar informes premium.",
  },
  {
    title: "Automatizaciones n8n",
    description:
      "Orquestación de sincronización, disparo de reportes, aprobaciones internas y entregas por canal.",
  },
];

const platformSignals = [
  {
    label: "Backend",
    value: "FastAPI + PostgreSQL",
  },
  {
    label: "Frontend",
    value: "React + Vite",
  },
  {
    label: "Flujos",
    value: "n8n + tareas programadas",
  },
  {
    label: "Salida",
    value: "PDF profesional + dashboard",
  },
];

const reportingStages = [
  "Captura de datos",
  "Normalización de métricas",
  "Análisis y narrativa",
  "Edición manual cuando aplique",
  "Exportación y entrega",
];

function App() {
  const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";

  return (
    <div className="page-shell">
      <div className="page-glow page-glow-left" />
      <div className="page-glow page-glow-right" />

      <header className="hero">
        <div className="hero-copy">
          <span className="eyebrow">Altinea Reporting Studio</span>
          <h1>
            Una base visual para convertir datos de pauta en reportes que sí se
            pueden operar, revisar y entregar.
          </h1>
          <p className="lead">
            Esta primera pantalla deja planteado el producto: login de equipo,
            reportes automáticos, edición manual controlada y automatizaciones
            conectadas con n8n.
          </p>

          <div className="chip-row">
            <span>React</span>
            <span>FastAPI</span>
            <span>PostgreSQL</span>
            <span>n8n</span>
            <span>Docker</span>
          </div>
        </div>

        <aside className="login-panel">
          <div className="panel-label">Ingreso del equipo</div>
          <h2>Acceso para operación manual</h2>

          <label className="field">
            <span>Correo</span>
            <input type="email" placeholder="analista@altinea.co" />
          </label>

          <label className="field">
            <span>Contraseña</span>
            <input type="password" placeholder="••••••••" />
          </label>

          <button type="button">Entrar al workspace</button>

          <p className="helper">
            La autenticación real se conectará al backend cuando activemos el
            módulo de usuarios y JWT.
          </p>

          <div className="api-note">
            <span>API base</span>
            <strong>{apiBaseUrl}</strong>
          </div>
        </aside>
      </header>

      <main className="content-grid">
        <section className="panel">
          <div className="section-head">
            <span className="panel-label">Capacidades</span>
            <h3>Cómo se reparte el producto</h3>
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
            <span className="panel-label">Flujo ideal</span>
            <h3>Pipeline del reporte</h3>
          </div>

          <ol className="timeline">
            {reportingStages.map((stage) => (
              <li key={stage}>{stage}</li>
            ))}
          </ol>
        </section>

        <section className="panel panel-wide">
          <div className="section-head">
            <span className="panel-label">Señales de plataforma</span>
            <h3>Base técnica para nube y operación continua</h3>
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

export default App;
