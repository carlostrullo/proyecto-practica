export const welcomeCapabilities = [
  {
    title: "Reduce horas operativas",
    description: "Disminuye el trabajo repetitivo en cada cierre de reporte.",
  },
  {
    title: "Explica mejor resultados",
    description: "Convierte datos y creativos en una lectura ejecutiva mas clara.",
  },
  {
    title: "Estandariza la entrega",
    description: "Mantiene una presentacion consistente en toda la cartera.",
  },
];

export const landingHighlights = [
  {
    title: "Base automatizada",
    description: "La estructura inicial del reporte se prepara con mas velocidad.",
  },
  {
    title: "Lectura ejecutiva",
    description: "Los hallazgos se priorizan para que el cliente entienda mas rapido.",
  },
  {
    title: "Entrega profesional",
    description: "Cada informe sale ordenado, uniforme y listo para presentar.",
  },
];

export const landingWorkflow = [
  {
    step: "01",
    title: "Datos",
    description: "Centraliza la informacion clave de cada cuenta.",
  },
  {
    step: "02",
    title: "Base",
    description: "Organiza KPIs y estructura sin empezar de cero.",
  },
  {
    step: "03",
    title: "Revision",
    description: "Ajusta hallazgos y recomendaciones antes de entregar.",
  },
  {
    step: "04",
    title: "Entrega",
    description: "Publica un informe claro y listo para presentar.",
  },
];

export const showcaseStats = [
  { label: "Tiempo operativo", value: "-61%", note: "por reporte" },
  { label: "Entregables", value: "128", note: "por mes" },
  { label: "Clientes activos", value: "12", note: "en seguimiento" },
];

export const homeTrustSignals = [
  "Meta Ads",
  "Reportes ejecutivos",
  "Revision manual",
  "Panel operativo",
  "Multi-cliente",
  "Entrega PDF",
];

export const homeRoleCards = [
  {
    title: "Direccion",
    description: "Visualiza el estado de cada cuenta con un resumen mas claro y defendible.",
  },
  {
    title: "Operacion",
    description: "Reduce el tiempo de armado y concentra el esfuerzo donde si agrega valor.",
  },
  {
    title: "Cuentas",
    description: "Entrega informes mas consistentes y sostenibles para cada cliente de la agencia.",
  },
];

export const homeHighlightsExpanded = [
  {
    title: "Base automatizada",
    description: "La estructura inicial del reporte se prepara con mucha menos friccion.",
  },
  {
    title: "Narrativa curada",
    description: "El equipo agrega criterio antes de entregar, no despues.",
  },
  {
    title: "Plantillas por cliente",
    description: "Cada cuenta mantiene formato, ritmo y nivel de presentacion.",
  },
  {
    title: "Vista ejecutiva",
    description: "Los resultados se leen con contexto y prioridad, no solo con numeros.",
  },
  {
    title: "Control del estado",
    description: "Todos saben que esta listo, que falta y que debe revisarse.",
  },
  {
    title: "Entrega consistente",
    description: "PDF, dashboard e insights quedan alineados bajo una sola experiencia.",
  },
];

export const homeModes = [
  {
    title: "Manual asistido",
    badge: "Para cuentas criticas",
    description: "Ideal cuando cada informe requiere una lectura muy editorial.",
    items: ["Notas manuales", "Ajuste fino por cliente", "Entrega cuidada"],
    cta: "Modo de alta revision",
  },
  {
    title: "Hibrido",
    badge: "Recomendado",
    description: "Combina base automatizada con revision final del equipo.",
    items: ["KPIs estructurados", "Insights revisados", "Flujo equilibrado"],
    cta: "Modo mas versatil",
  },
  {
    title: "Automatico",
    badge: "Para escalar",
    description: "Pensado para operaciones que necesitan velocidad y continuidad.",
    items: ["Corridas programadas", "Menos trabajo repetitivo", "Salida consistente"],
    cta: "Modo de alto volumen",
  },
];

export const homeFaqs = [
  {
    question: "Que tipo de reportes puede operar Altinea?",
    answer: "Reportes ejecutivos, operativos y entregables por cliente con diferentes niveles de revision.",
  },
  {
    question: "El equipo puede editar el reporte antes de entregarlo?",
    answer: "Si. La plataforma esta pensada para mantener una base automatizada y una revision manual final.",
  },
  {
    question: "Puede adaptarse al estilo de cada cliente?",
    answer: "Si. La estructura permite trabajar con plantillas, secciones y narrativa segun el tipo de cuenta.",
  },
  {
    question: "Solo sirve para Meta Ads?",
    answer: "El enfoque actual parte desde pauta, pero la operacion esta preparada para crecer hacia mas fuentes.",
  },
];

export const homeFooterGroups = [
  {
    title: "Producto",
    items: ["Beneficios", "Modalidades", "Flujo", "FAQ"],
  },
  {
    title: "Uso",
    items: ["Clientes", "Reportes", "Revision", "Entrega"],
  },
  {
    title: "Acceso",
    items: ["Plataforma", "Login", "Dashboard", "Soporte"],
  },
];

export const dashboardStats = [
  { label: "Clientes activos", value: "12", delta: "+3 este mes" },
  { label: "Reportes listos", value: "28", delta: "8 por revisar" },
  { label: "Tiempo promedio", value: "42 min", delta: "-61%" },
  {
    label: "Flujos activos",
    value: "06",
    delta: "Core listo",
  },
];

export const dashboardMetricCards = [
  {
    label: "Reportes del mes",
    value: "128",
    trend: "+14%",
    helper: "vs. abril",
    icon: "RP",
  },
  {
    label: "Clientes activos",
    value: "12",
    trend: "+3",
    helper: "nuevos este mes",
    icon: "CL",
  },
  {
    label: "Pendientes",
    value: "08",
    trend: "-2",
    helper: "por revisar hoy",
    icon: "RV",
  },
  {
    label: "Tiempo medio",
    value: "42 min",
    trend: "-61%",
    helper: "vs. manual",
    icon: "TM",
  },
];

export const dashboardCharts = [
  {
    title: "Flujo de reportes",
    subtitle: "Ultimos 6 meses",
    footer: "Produccion estable en cuentas activas",
    type: "line" as const,
    values: [18, 24, 28, 33, 38, 44],
    labels: ["Ene", "Feb", "Mar", "Abr", "May", "Jun"],
  },
  {
    title: "Ritmo semanal",
    subtitle: "Entrega por estado",
    footer: "La revision final sigue siendo el cuello principal",
    type: "bar" as const,
    values: [12, 18, 9, 15, 11, 19, 14],
    labels: ["L", "M", "M", "J", "V", "S", "D"],
  },
];

export const dashboardFocusItems = [
  {
    label: "Listos para enviar",
    value: "18",
    note: "4 saldran hoy antes de las 6 pm",
  },
  {
    label: "En revision",
    value: "08",
    note: "3 requieren notas manuales",
  },
  {
    label: "Sincronizacion",
    value: "03",
    note: "Meta Ads actualizando periodos",
  },
];

export const dashboardClientOverview = [
  {
    client: "Dra. Alejandra",
    vertical: "Salud estetica",
    owner: "Valentina G.",
    cadence: "Mensual ejecutivo",
    status: "Listo",
  },
  {
    client: "Clinica North",
    vertical: "Odontologia",
    owner: "Juan S.",
    cadence: "Semanal operativo",
    status: "Revision",
  },
  {
    client: "Growth Sprint",
    vertical: "Cursos y coaching",
    owner: "Luisa M.",
    cadence: "Mensual ejecutivo",
    status: "Sync",
  },
  {
    client: "Vision Dental",
    vertical: "Salud",
    owner: "Camilo A.",
    cadence: "Mensual ejecutivo",
    status: "Aprobar",
  },
];

export const dashboardTimeline = [
  {
    title: "Meta sync completado",
    time: "Hoy, 9:20 AM",
    detail: "Dra. Alejandra y Vision Dental ya tienen snapshot del periodo.",
  },
  {
    title: "Resumen ejecutivo listo",
    time: "Hoy, 11:10 AM",
    detail: "Clinica North quedo listo para revision final.",
  },
  {
    title: "Revision manual pendiente",
    time: "Hoy, 2:30 PM",
    detail: "Growth Sprint necesita cierre editorial antes de exportar.",
  },
  {
    title: "Entrega programada",
    time: "Hoy, 5:45 PM",
    detail: "Tres reportes deben salir antes de finalizar la jornada.",
  },
];

export const dashboardActivities = [
  {
    title: "Captura",
    description: "Metricas y snapshots por cliente.",
    progress: "84%",
  },
  {
    title: "Revision",
    description: "Notas, creativos y narrativa.",
    progress: "61%",
  },
  {
    title: "Entrega",
    description: "Aprobacion, PDF y envio.",
    progress: "73%",
  },
];

export const clientCards = [
  {
    name: "Dra. Alejandra",
    vertical: "Salud estetica",
    owner: "Valentina G.",
    nextReport: "17 Abr 2026",
    sync: "Hace 9 min",
    status: "Listo",
    channels: ["Meta Ads", "WhatsApp"],
  },
  {
    name: "Clinica North",
    vertical: "Odontologia",
    owner: "Juan S.",
    nextReport: "18 Abr 2026",
    sync: "Hace 24 min",
    status: "Revision",
    channels: ["Meta Ads", "Landing"],
  },
  {
    name: "Growth Sprint",
    vertical: "Coaching y cursos",
    owner: "Luisa M.",
    nextReport: "19 Abr 2026",
    sync: "Hace 6 min",
    status: "Sync",
    channels: ["Meta Ads", "CRM"],
  },
  {
    name: "Vision Dental",
    vertical: "Salud",
    owner: "Camilo A.",
    nextReport: "22 Abr 2026",
    sync: "Hace 43 min",
    status: "Aprobar",
    channels: ["Meta Ads", "Calls"],
  },
];

export const reportTemplates = [
  {
    name: "Mensual ejecutivo",
    format: "PDF + dashboard",
    audience: "Cliente",
    mode: "Hibrido",
  },
  {
    name: "Semanal operativo",
    format: "Panel interno",
    audience: "Equipo",
    mode: "Automatico",
  },
  {
    name: "Lead performance",
    format: "Resumen comercial",
    audience: "Ventas",
    mode: "Hibrido",
  },
];

export const reportRuns = [
  { client: "Dra. Alejandra", stage: "Resumen ejecutivo", owner: "Valentina", due: "Hoy 6:00 pm" },
  { client: "Clinica North", stage: "Notas manuales", owner: "Juan", due: "Manana 9:30 am" },
  { client: "Growth Sprint", stage: "Meta sync", owner: "System", due: "Hoy 4:40 pm" },
];

export const architectureLayers = [
  "React: workspace visual",
  "Acceso seguro",
  "Gateway de entrada",
  "Motor de reportes",
  "Procesamiento en segundo plano",
  "Automatizaciones",
];

export const infrastructureSignals = [
  { label: "Acceso", value: "Seguro" },
  { label: "Gateway", value: "Activo" },
  { label: "Procesos", value: "En cola" },
  { label: "Servicio", value: "Protegido" },
];
