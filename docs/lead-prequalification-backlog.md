# Lead Prequalification Backlog

Fecha de contexto: 2026-06-04

Este backlog prioriza un MVP simple, auditable y alineado con la operacion real: el closer sigue trabajando en Grow Level y recibe alertas internas por WhatsApp.

## MVP recomendado

Hipotesis validada: el MVP debe empezar con n8n como orquestador, webhooks de Grow Level/GoHighLevel, backend propio para trazabilidad, LLM via API para clasificacion/resumen/scoring, RAG basico, reglas explicitas para informacion sensible, alertas por WhatsApp al closer y sin entrenamiento local al inicio.

Alcance MVP:

- Detectar nuevo lead o mensaje inbound desde Grow Level.
- Normalizar contacto, telefono, conversacion y mensaje.
- Consultar mensajes recientes si el webhook no trae contexto suficiente.
- Extraer senales comerciales con LLM en salida estructurada.
- Calcular score inicial 0-100 con reglas + LLM.
- Guardar score, resumen, objeciones, preguntas hechas y proxima accion.
- Enviar alerta por WhatsApp al closer si el lead supera umbral.
- Crear nota/tag en Grow Level si el permiso lo permite.
- Registrar todo en Postgres.
- Implementar un flujo basico de preguntas internas del closer al WhatsApp Business del account manager.
- Escalar manualmente al account manager cuando requiera validacion del cliente.

Fuera del MVP:

- Entrenar modelo local.
- Fine-tuning.
- Bot directo en grupos de WhatsApp.
- Dashboard completo.
- Automatizar cambios criticos en CRM sin revision.
- Respuestas masivas o spam.

## Plan por fases

### Fase 0: preparacion y accesos

Objetivo: validar que el flujo es tecnicamente posible con las cuentas reales.

Tareas:

- Obtener acceso sandbox o subcuenta de prueba en Grow Level.
- Confirmar permisos de API: contactos, conversaciones, mensajes, notas, tags, oportunidades y webhooks.
- Confirmar eventos disponibles: `ContactCreate`, `InboundMessage`, `OpportunityCreate`, `OpportunityStageUpdate`.
- Confirmar si el webhook trae `contactId`, `conversationId`, `from`, `body`, `locationId` y `messageId`.
- Confirmar link directo a contacto/conversacion.
- Definir closer piloto, account manager piloto y cliente piloto.
- Definir fuente oficial vigente de precios/politicas.

Criterios de aceptacion:

- Existe una subcuenta de prueba.
- Se recibe un webhook real en n8n o backend.
- Se puede obtener un contacto por API.
- Se puede leer una conversacion/mensajes recientes.
- Se puede crear una nota/tag de prueba.
- Se puede enviar un WhatsApp 1:1 interno al closer.

Dificultad: media por dependencias externas.

### Fase 1: ingestion y modelo canonico

Objetivo: guardar eventos de leads sin perder trazabilidad.

Tareas de codigo:

- Crear modelos/migracion para `lead_contacts`, `lead_conversations`, `lead_messages`, `agent_decisions`, `audit_events`.
- Crear endpoints internos protegidos para ingestion desde n8n.
- Implementar idempotencia por `provider`, `location_id`, `message_id`/`event_id`.
- Guardar payload crudo minimizado y payload normalizado.
- Asociar todo a `client_id`.

Tareas n8n:

- Workflow `lead-intake-ghl-inbound-message`.
- Nodo webhook o HighLevel trigger.
- Normalizacion minima.
- HTTP request al backend.
- Rama de error y reintento.

Criterios de aceptacion:

- Un mensaje inbound crea o actualiza contacto, conversacion y mensaje.
- Eventos duplicados no crean duplicados.
- Hay audit log por evento.
- No se imprimen tokens ni secretos.

Dificultad: media.

### Fase 2: scoring y alerta al closer

Objetivo: priorizar leads y alertar solo cuando tiene valor comercial.

Tareas de codigo:

- Crear modelos `lead_scores`, `prompt_versions`, `agent_actions`.
- Crear servicio de scoring hibrido.
- Crear prompt versionado para extraccion estructurada.
- Crear reglas de categoria: caliente, tibio, frio, no calificado.
- Crear plantilla de alerta para WhatsApp.
- Crear endpoint para que n8n pida evaluacion y reciba `alert_required`.

Tareas n8n:

- Llamar backend para evaluar lead.
- Si `alert_required = true`, enviar WhatsApp al closer.
- Si se puede, crear nota/tag en Grow Level.
- Guardar resultado de alerta en backend.

Criterios de aceptacion:

- El score devuelve 0-100, categoria, razon, confianza y proxima accion.
- La alerta incluye nombre, telefono, link/referencia a Grow Level, score, resumen, objeciones y texto `Responder desde Grow Level`.
- Los leads de baja prioridad no generan ruido innecesario.

Dificultad: media-alta.

### Fase 3: RAG y source of truth

Objetivo: responder FAQ sin inventar y sin usar precios historicos como vigentes.

Tareas:

- Crear tablas `knowledge_documents`, `knowledge_chunks`, `source_of_truth_entries`.
- Definir estructura de documentos aprobados por cliente.
- Implementar ingestion de documentos aprobados.
- Implementar retrieval con metadata: cliente, tipo, vigencia, sensibilidad.
- Crear reglas: precios/politicas solo desde `source_of_truth_entries`.
- Crear evaluacion de confianza y escalation gate.

Criterios de aceptacion:

- El agente responde solo si tiene fuente valida.
- Las respuestas de precio/promocion/garantia sin fuente vigente escalan.
- Se guarda que fuente fue usada.

Dificultad: media.

### Fase 4: puente de conocimiento operativo

Objetivo: resolver dudas del closer sin darle acceso directo al grupo del cliente.

MVP seguro:

- Closer escribe al WhatsApp Business del account manager.
- n8n recibe mensaje 1:1.
- Backend identifica closer, cliente y contexto si el mensaje trae link/contacto.
- Agente intenta responder con RAG/source of truth.
- Si no sabe, crea escalacion pendiente.
- Account manager revisa y consulta al grupo del cliente manualmente o por canal autorizado validado.
- Respuesta vuelve al sistema y se entrega al closer.

Criterios de aceptacion:

- Se sabe que closer origino la pregunta.
- Se registra que se consulto antes de escalar.
- Se registra por que escalo.
- La respuesta al closer queda auditada.
- La respuesta no entra automaticamente a knowledge base si es sensible.

Dificultad: alta por restricciones de WhatsApp grupos.

### Fase 5: dashboard minimo

Objetivo: dar visibilidad operativa sin construir un CRM paralelo.

Pantallas minimas:

- Lista de leads con score, categoria, estado, closer y ultima actividad.
- Detalle de lead con resumen, mensajes relevantes, objeciones y proxima accion.
- Cola de escalaciones pendientes.
- Revision de respuestas sugeridas para knowledge base.
- Configuracion de reglas por cliente.

Criterios de aceptacion:

- Un manager puede auditar por que se alerto un lead.
- Un account manager puede aprobar/rechazar knowledge entries.
- Un closer no necesita el dashboard para operar; le basta Grow Level + WhatsApp.

Dificultad: media.

### Fase 6: evaluacion avanzada de IA

Objetivo: decidir con datos si vale la pena fine-tuning o modelo local.

Tareas:

- Crear dataset etiquetado.
- Medir precision de clasificacion caliente/tibio/frio/no calificado.
- Medir costo por conversacion.
- Medir latencia.
- Comparar LLM API vs modelo local para clasificacion.
- Probar fine-tuning solo si hay dataset suficiente y casos repetibles.

Criterios de aceptacion:

- Existe baseline.
- Hay matriz de confusion.
- Hay costo por 1.000 conversaciones.
- Hay decision documentada.

Dificultad: media-alta.

## Historias de usuario

- Como closer, quiero recibir por WhatsApp los leads mas prioritarios con contexto claro para entrar a Grow Level y responder rapido.
- Como closer, quiero preguntar dudas operativas al WhatsApp Business del account manager sin entrar al grupo del cliente.
- Como account manager, quiero ver que preguntas se escalaron, por que y que respuesta se entrego.
- Como gerente comercial, quiero auditar por que un lead fue marcado caliente.
- Como administrador, quiero configurar reglas de scoring por cliente sin tocar codigo.
- Como equipo de operaciones, quiero que precios y politicas se respondan solo desde informacion vigente aprobada.
- Como cliente de la agencia, quiero que el sistema no prometa condiciones desactualizadas.

## Priorizacion tecnica

P0:

- Webhook intake.
- Modelo canonico de contacto/conversacion/mensaje.
- Idempotencia.
- Score estructurado.
- Alertas 1:1 al closer.
- Logs/auditoria.
- Source of truth para informacion sensible.

P1:

- RAG basico.
- Notas/tags en Grow Level.
- Puente de preguntas al account manager.
- Escalaciones pendientes.
- Prompts versionados.

P2:

- Dashboard minimo.
- Knowledge review.
- Metricas de eficiencia.
- Evaluaciones de calidad.

P3:

- Modelo local.
- Fine-tuning.
- Integracion avanzada con grupos si proveedor autorizado lo permite.

## Que puede hacerse con n8n

- Recibir webhooks de Grow Level.
- Normalizar payloads simples.
- Llamar endpoints del backend.
- Orquestar LLM y RAG para prototipos.
- Enviar WhatsApp Business Cloud 1:1.
- Reintentos y ramas de error.
- Flujos de aprobacion basicos.
- Formularios internos para account manager.

## Que requiere codigo

- Modelo de datos canonico y multi-cliente.
- Idempotencia robusta.
- Auditoria persistente.
- Scoring versionado.
- Reglas de seguridad y anti-alucinacion.
- API interna para n8n.
- Dashboard futuro.
- Control de permisos por rol.
- Evaluacion y monitoreo.

## Que requiere credenciales o acceso externo

- Grow Level/GoHighLevel API token u OAuth app.
- Location/sub-account IDs.
- Webhook secrets o mecanismo de verificacion.
- WhatsApp Business Account ID.
- WhatsApp phone number ID.
- WhatsApp access token.
- Numeros del closer/account manager autorizados.
- LLM API key.
- Embeddings API key si aplica.
- Acceso al historico de conversaciones.
- Permisos para crear notas/tags en Grow Level.

## Riesgos

- Grow Level puede no exponer todo el contexto necesario en webhook.
- Mensajes pueden llegar duplicados o fuera de orden.
- WhatsApp grupos puede no ser viable via API oficial estandar.
- El closer puede recibir demasiadas alertas si umbral queda bajo.
- Historico puede contener informacion desactualizada.
- LLM puede equivocarse si no hay guardrails.
- Sin source of truth vigente, respuestas comerciales sensibles deben escalar.

## Primeros cambios concretos propuestos

Antes de implementar se deberia tocar o crear:

Archivos a crear:

- `backend/app/models/lead.py`
- `backend/app/models/lead_message.py`
- `backend/app/models/lead_score.py`
- `backend/app/models/agent_decision.py`
- `backend/app/schemas/lead.py`
- `backend/app/services/lead_ingestion_service.py`
- `backend/app/services/lead_scoring_service.py`
- `backend/app/api/routes/leads.py`
- `backend/alembic/versions/<timestamp>_create_lead_prequalification_tables.py`
- `n8n/workflows/lead-intake-ghl-inbound-message.json`
- `n8n/workflows/lead-alert-whatsapp-closer.json`

Archivos a modificar:

- `backend/app/api/router.py` para incluir rutas nuevas.
- `backend/app/models/base.py` o imports de modelos si el patron de Alembic lo requiere.
- `.env.example` para variables nuevas.
- `docker-compose.yml` solo si se agrega vector database externo; no necesario si se usa Postgres al inicio.

Dependencias posibles:

- MVP sin vector: no necesariamente requiere nuevas dependencias backend para ingestion basica.
- Para LLM API: podria usarse `httpx` ya existente.
- Para embeddings en Postgres: evaluar `pgvector` en Postgres y libreria Python si se decide.

Endpoints propuestos:

- `POST /api/v1/leads/webhooks/ghl/inbound-message`
- `POST /api/v1/leads/webhooks/ghl/contact`
- `POST /api/v1/leads/{lead_id}/score`
- `GET /api/v1/leads`
- `GET /api/v1/leads/{lead_id}`
- `POST /api/v1/leads/{lead_id}/actions/alert-closer`
- `POST /api/v1/knowledge/escalations`

Decision: estos cambios todavia no estan implementados.
