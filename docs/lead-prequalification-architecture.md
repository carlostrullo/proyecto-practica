# Lead Prequalification Architecture

Fecha de contexto: 2026-06-04

Este documento define la arquitectura recomendada para el Entregable 4: pre-calificacion automatica de leads y puente de conocimiento operativo. No reemplaza Grow Level/GoHighLevel como CRM principal. El closer debe seguir respondiendo desde Grow Level; WhatsApp se usa como canal interno de alerta y consulta.

## Diagnostico del proyecto actual

El repositorio actual esta orientado al Entregable 3 de reportes de Meta Ads.

Stack existente:

- Backend: FastAPI, SQLAlchemy 2.x, Alembic, PostgreSQL, `httpx`.
- Frontend: React + Vite, autenticacion con Keycloak, exportacion de reportes.
- Infra local: Docker Compose con Postgres, RabbitMQ, Keycloak, Kong, frontend, backend y n8n.
- Automatizacion: servicio n8n disponible bajo perfil `automation`, con carpeta `n8n/workflows/` lista para versionar workflows.
- Seguridad base: Keycloak, bearer tokens, CORS centralizado y gateway Kong.
- Dominio funcional actual: clientes, conexiones Meta, cuentas publicitarias, reportes y snapshots de metricas.

Hallazgos relevantes:

- No existen todavia modelos, rutas ni servicios para leads, conversaciones, scoring, knowledge base, escalaciones o auditoria de agentes.
- n8n no tiene workflows oficiales exportados en el repositorio; solo existe la estructura para guardarlos.
- RabbitMQ esta disponible y puede servir para desacoplar eventos de lead, scoring, alertas y reintentos.
- La tabla `clients` ya permite asociar informacion por cliente; debe reutilizarse como raiz multi-cliente.
- La logica de reportes debe mantenerse separada del nuevo dominio comercial.
- `.env` y `.env.example` contienen variables de plataforma, Meta, Keycloak, Postgres, RabbitMQ y n8n; no contienen variables de Grow Level, WhatsApp, LLM ni vector database.

Que esta relacionado con reportes:

- `backend/app/services/insight_service.py`: consulta y normalizacion de metricas Meta Ads.
- `backend/app/services/report_service.py`: generacion y persistencia del reporte manual.
- `backend/app/api/routes/reports.py`: endpoints de reportes.
- `frontend/src/studio/ReportsPage.tsx`: interfaz de reportes, popup y exportaciones.
- `docs/templates/`: plantillas visuales de reportes.

Que puede reutilizarse para pre-calificacion:

- `clients` como entidad raiz por cliente.
- Keycloak para proteger dashboard y endpoints administrativos.
- PostgreSQL y Alembic para trazabilidad del nuevo dominio.
- n8n para intake de webhooks, orquestacion y alertas.
- RabbitMQ para desacoplar eventos si el volumen sube.
- Kong para exponer APIs internas/externas con una ruta consistente.
- Patron FastAPI + schemas + services + models ya usado en backend.

Que falta para el Entregable 4:

- Conexion Grow Level/GoHighLevel.
- Webhooks de leads y conversaciones.
- Modelos de leads, conversaciones y mensajes.
- Scoring comercial versionado.
- Prompts versionados.
- Logs de decision del agente.
- Knowledge base y source of truth.
- Flujo de alertas WhatsApp al closer.
- Flujo puente closer -> account manager -> cliente -> closer.
- Dashboard operativo minimo.

## Fuentes externas verificadas

Se revisaron fuentes oficiales o cercanas al proveedor para confirmar capacidades iniciales:

- HighLevel API: contactos, conversaciones, mensajes, notas, webhooks y autorizacion.
  - https://marketplace.gohighlevel.com/docs/
  - https://marketplace.gohighlevel.com/docs/ghl/contacts/contacts/
  - https://marketplace.gohighlevel.com/docs/ghl/conversations/conversations/
  - https://marketplace.gohighlevel.com/docs/ghl/conversations/messages/
  - https://marketplace.gohighlevel.com/docs/category/webhook/
  - https://marketplace.gohighlevel.com/docs/webhook/InboundMessage/
  - https://marketplace.gohighlevel.com/docs/Authorization/authorization_doc/
- n8n: nodo de HighLevel, nodo de WhatsApp Business Cloud, RAG y human fallback.
  - https://docs.n8n.io/integrations/builtin/app-nodes/n8n-nodes-base.highlevel/
  - https://docs.n8n.io/integrations/builtin/app-nodes/n8n-nodes-base.whatsapp/
  - https://docs.n8n.io/advanced-ai/rag-in-n8n/
  - https://docs.n8n.io/advanced-ai/examples/human-fallback/
- LeadConnector/HighLevel WhatsApp support: los mensajes de grupos de WhatsApp no son soportados por la Business Platform API usada por CRM.
  - https://help.leadconnectorhq.com/support/solutions/articles/155000007911-whatsapp-unsupported-message-type

Nota critica: el flujo "agente envia al grupo del cliente y lee respuestas del grupo" no debe asumirse viable con la API oficial estandar de WhatsApp Business. Para MVP se recomienda una alternativa auditable con aprobacion/manualidad del account manager o validar un proveedor autorizado que soporte grupos sin romper politicas.

## Arquitectura recomendada

Recomendacion concreta: sistema hibrido con n8n como orquestador, backend propio para estado/auditoria/scoring, LLM via API para clasificacion/resumen, RAG basico para conocimiento, reglas explicitas para informacion sensible y WhatsApp solo como canal interno 1:1.

Diagrama textual:

```text
Grow Level / GoHighLevel
  - ContactCreate, ContactUpdate, InboundMessage, Opportunity*
  - Contacts, Conversations, Messages, Notes, Tags
        |
        | webhooks / polling controlado
        v
n8n Orchestrator
  - valida evento
  - normaliza payload
  - aplica idempotencia inicial
  - llama backend
        |
        v
FastAPI Lead Intelligence API
  - ingestion endpoints
  - estado por cliente/contacto/conversacion
  - scoring deterministico + LLM
  - decision log
  - alert intent
        |
        +---- PostgreSQL: leads, messages, scores, audit, prompts
        +---- Vector store: knowledge chunks, historic conversation embeddings
        +---- LLM API: extraction, summary, classification
        +---- Source of truth: precios, politicas, disponibilidad, garantias
        |
        v
n8n notification workflows
  - WhatsApp Business Cloud 1:1 al closer
  - nota/tag/update en Grow Level
  - reintentos y errores
        |
        v
Closer
  - recibe alerta interna
  - entra a Grow Level
  - responde desde Grow Level
```

Puente de conocimiento operativo:

```text
Closer
  -> WhatsApp Business del account manager
  -> n8n / webhook autorizado
  -> Lead Intelligence API
  -> RAG + source of truth + reglas
  -> si confianza alta: respuesta 1:1 al closer
  -> si requiere validacion del cliente:
       crea escalacion auditada
       account manager aprueba/reenruta al grupo del cliente
       respuesta del cliente se registra
       agente responde al closer
       knowledge base queda como sugerencia pendiente de aprobacion
```

## Modulo A: agente de pre-calificacion

Responsabilidad:

- Detectar nuevo lead o nuevo mensaje desde Grow Level.
- Consultar contexto del contacto/conversacion.
- Hacer preguntas repetitivas de calificacion cuando aplique.
- Responder FAQ solo con fuente valida y confianza suficiente.
- Identificar dolor, urgencia, presupuesto, autoridad, timing, interes, objeciones y encaje.
- Calcular score de 0 a 100.
- Clasificar lead como caliente, tibio, frio o no calificado.
- Alertar al closer por WhatsApp cuando el lead sea prioritario.
- Registrar la decision y dejar trazabilidad.

Regla operativa obligatoria:

- La alerta al closer debe decir claramente: `Responder desde Grow Level`.
- El closer no debe cerrar ni responder leads desde WhatsApp.

Contenido minimo de la alerta:

- Nombre del lead si esta disponible.
- Numero de telefono.
- Link directo o referencia al contacto/conversacion en Grow Level.
- Score de 0 a 100.
- Categoria: caliente, tibio, frio o no calificado.
- Razon del score.
- Resumen breve de la conversacion.
- Objeciones detectadas.
- Preguntas hechas por el agente.
- Respuestas relevantes del lead.
- Proxima mejor accion.
- Nivel de urgencia.
- Texto explicito: `Responder desde Grow Level`.

## Modulo B: puente de conocimiento operativo

Responsabilidad:

- Ayudar al closer cuando tenga dudas sobre oferta, objeciones, condiciones o preguntas del prospecto.
- Usar el WhatsApp Business del account manager como canal autorizado.
- Consultar base de conocimiento, historico, source of truth y reglas.
- Escalar si la respuesta requiere validacion humana o informacion vigente.
- Registrar quien pregunto, que se consulto, que se envio, quien respondio y que se reutiliza.

Diseno recomendado para MVP:

- No intentar leer o escribir directamente en grupos de WhatsApp del cliente hasta validar soporte oficial/proveedor autorizado.
- Crear escalaciones pendientes para que el account manager apruebe y copie la pregunta al grupo del cliente o use un canal autorizado.
- Si el account manager recibe respuesta del cliente, la respuesta puede cargarse por WhatsApp 1:1, formulario n8n o dashboard minimo.
- El agente devuelve la respuesta al closer y marca si es reutilizable, sensible o requiere aprobacion antes de entrar a knowledge base.

## Modelo inicial de scoring

Puntaje base de 0 a 100:

- Dolor/necesidad clara: 0 a 15.
- Urgencia/timing: 0 a 15.
- Presupuesto/capacidad economica: 0 a 15.
- Autoridad de decision: 0 a 10.
- Encaje con servicio/oferta: 0 a 15.
- Interaccion y calidad de respuestas: 0 a 10.
- Senales de compra: 0 a 15.
- Objeciones/resistencias: -15 a 0.
- Calidad de datos/contactabilidad: 0 a 5.

Categorias:

- Caliente: 75 a 100, alta prioridad para closer.
- Tibio: 50 a 74, requiere seguimiento y una siguiente pregunta.
- Frio: 25 a 49, bajo interes o baja urgencia.
- No calificado: 0 a 24, informacion insuficiente o mal encaje.

Cada score debe guardar:

- `score`
- `category`
- `confidence`
- `score_reasons`
- `missing_information`
- `detected_objections`
- `next_best_action`
- `model_version`
- `rules_version`
- `prompt_version`

## Estrategia de IA recomendada

No recomiendo entrenar un modelo local al inicio. La forma mas simple, segura y auditable para este proyecto es:

1. Reglas de negocio para limites, escalamiento, score minimo y acciones permitidas.
2. LLM via API para extraer variables, resumir conversacion, detectar objeciones y redactar alertas.
3. RAG con historico limpio + base de conocimiento aprobada.
4. Source of truth separado para precios, politicas, disponibilidad, garantias, promociones y condiciones actuales.
5. Logs y evaluacion para decidir si mas adelante conviene fine-tuning o modelo local.

Comparacion resumida:

| Opcion | Recomendacion | Motivo |
| --- | --- | --- |
| LLM via API | Si, MVP | Rapido, buena calidad, menor complejidad inicial. |
| RAG | Si, MVP | Permite usar historico y conocimiento sin reentrenar. |
| Reglas de negocio | Si, obligatorio | Controla riesgos, scoring y escalamiento. |
| Agente con herramientas | Si, acotado | Util para consultar CRM, RAG y source of truth. |
| n8n + llamadas a API | Si, MVP | Encaja con el repo y reduce codigo de orquestacion. |
| OpenClaw/framework de agentes | Evaluar despues | No es necesario para el primer MVP si n8n + backend cubren el flujo. |
| Fine-tuning | No al inicio | Requiere dataset etiquetado y evaluacion; no resuelve informacion vigente. |
| Modelo local | No al inicio | Mas mantenimiento, evaluacion y privacidad operacional; util luego para clasificacion barata si hay volumen. |
| Entrenamiento local | No recomendado ahora | Costoso en tiempo y dificil de auditar para MVP comercial. |

## Evaluacion de estrategia IA

| Opcion | Ventajas | Desventajas | Costo | Complejidad | Tiempo MVP | Riesgos | Mantenibilidad | Privacidad | Calidad esperada | Cuando si | Cuando no |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| LLM via API | Alta calidad inicial, salida estructurada, rapido de integrar con `httpx` o n8n | Costo variable, datos salen a proveedor, dependencia externa | Medio por uso | Baja-media | Dias | Latencia, limites, privacidad | Alta si prompts estan versionados | Requiere minimizacion/anonimizacion | Alta para resumen/extraccion | MVP, scoring, resumen, FAQ con fuentes | Datos ultra sensibles sin contrato o sin redaccion |
| Modelo local | Control de datos, costo marginal bajo a escala | Setup, GPU, monitoreo, calidad variable | Bajo por request, alto en operacion | Alta | Semanas | Drift, baja calidad, mantenimiento | Media-baja al inicio | Alta si corre local | Media para clasificacion; incierta para conversacion | Fase futura con dataset y baseline | MVP comercial o respuestas sensibles |
| Fine-tuning | Consistencia en tareas repetitivas | Requiere dataset etiquetado y evaluacion | Medio-alto | Alta | Semanas | Sobreajuste, datos viejos | Media | Depende del proveedor | Buena para clasificacion estrecha | Si hay 1.000+ casos limpios | Responder precios/politicas vigentes |
| Entrenamiento local | Control total | Muy costoso y dificil de justificar | Alto | Muy alta | Meses | Calidad, infraestructura, seguridad | Baja para este equipo | Alta localmente | Incierta | Investigacion futura | Entregable 4 MVP |
| RAG | Respuestas aterrizadas en fuentes, actualizable | Requiere buena curacion y metadata | Bajo-medio | Media | Dias-semanas | Retrieval incorrecto | Alta | Buena si se anonimiza | Alta con documentos aprobados | FAQ, objeciones, scripts | Como unica defensa para precios sin source of truth |
| Reglas de negocio | Auditable, barata, evita acciones peligrosas | Menos flexible | Bajo | Baja | Dias | Reglas incompletas | Alta | Alta | Alta para control | Siempre | Nunca como unico "entendimiento" del lenguaje |
| Agente con herramientas | Puede consultar CRM, RAG y source of truth antes de actuar | Mas puntos de falla | Medio | Media-alta | Semanas | Acciones erroneas si no hay permisos | Media | Controlable | Alta si herramientas estan acotadas | Cuando necesita decidir/consultar | Si no hay logs o permisos claros |
| OpenClaw/framework similar | Puede ordenar agentes complejos | Dependencia adicional y curva de aprendizaje | Medio | Media-alta | Semanas | Sobrediseno | Media | Depende despliegue | Depende implementacion | Fase 2+ si n8n/backend se queda corto | MVP |
| n8n + modelos externos | Rapido, visible, facil de ajustar | Logica compleja puede volverse dificil de versionar | Bajo-medio | Baja-media | Dias | Workflows fragiles si crecen sin disciplina | Media | Depende credenciales/logs | Buena para MVP | Orquestacion, alertas, prototipos | Estado canonico o reglas criticas |
| Sistema hibrido | Balance entre velocidad, control y auditoria | Requiere definir fronteras | Medio | Media | Semanas | Integraciones externas | Alta si backend es fuente de verdad | Buena con minimizacion | Alta | Recomendado | Si se intenta meter todo en n8n sin backend |

Recomendacion final para este proyecto:

- MVP: n8n + backend FastAPI + Postgres + LLM API + RAG basico + reglas + WhatsApp 1:1.
- No usar OpenClaw en el primer bloque; documentarlo como opcion si el agente necesita planificacion multi-paso mas compleja.
- No hacer fine-tuning ni modelo local hasta tener dataset etiquetado, metricas y costo real por conversacion.
- Mantener source of truth fuera del historico para cualquier informacion comercial cambiante.

## Estrategia anti-alucinaciones

El agente solo debe responder si puede respaldar la respuesta con alguna de estas fuentes:

- Source of truth vigente.
- Documento aprobado en knowledge base.
- Respuesta historica marcada como reutilizable y no sensible.
- Regla de negocio explicita.

Debe escalar si:

- La pregunta toca precios, promociones, politicas, garantias, disponibilidad o promesas de resultado y no hay fuente vigente.
- La confianza esta por debajo del umbral.
- Hay conflicto entre historico y source of truth.
- El lead pide una condicion especial.
- El mensaje contiene ambiguedad que puede afectar la venta.

Cada respuesta debe guardar:

- Fuentes consultadas.
- Resultado de retrieval.
- Confianza.
- Razon de respuesta o escalamiento.
- Texto enviado.
- Canal usado.
- Usuario/agente responsable.

## Source of truth para informacion sensible

Crear una capa separada de informacion vigente por cliente:

- `official_offer`
- `current_prices`
- `current_promotions`
- `availability`
- `warranty_policy`
- `payment_terms`
- `delivery_terms`
- `approved_faq`
- `last_approved_by`
- `valid_from`
- `valid_until`
- `requires_human_approval`

El historico puede sugerir respuestas, pero no debe ser autoridad para precios o condiciones actuales.

## Modelo de datos propuesto

Tablas iniciales sugeridas:

- `ghl_connections`: credenciales y ubicaciones/subcuentas por cliente, sin exponer tokens en logs.
- `lead_contacts`: espejo minimo del contacto de Grow Level.
- `lead_conversations`: hilo/conversacion normalizada.
- `lead_messages`: mensajes normalizados con direccion, canal, timestamp y payload minimizado.
- `lead_scores`: score vigente e historico de cambios.
- `agent_decisions`: decisiones del agente, fuentes, confianza y accion tomada.
- `agent_actions`: mensajes enviados, notas creadas, tags aplicados, alertas enviadas.
- `knowledge_documents`: documentos aprobados o candidatos.
- `knowledge_chunks`: chunks para RAG con metadata y version.
- `source_of_truth_entries`: informacion vigente y aprobada.
- `escalation_requests`: preguntas al account manager/cliente y estado de resolucion.
- `audit_events`: bitacora inmutable de eventos importantes.
- `prompt_versions`: prompts versionados para clasificacion, resumen, FAQ y alerta.

Separacion importante:

- No mezclar mensajes crudos de leads con reportes Meta.
- No guardar mas datos personales de los necesarios.
- Mantener `client_id` en todas las tablas del dominio de leads.

## Integraciones

Grow Level / GoHighLevel:

- Inbound recomendado: webhooks `ContactCreate`, `ContactUpdate`, `InboundMessage`, `Opportunity*`.
- Outbound recomendado: notas/tags en contacto, actualizacion de opportunity si el permiso lo permite, y lectura de mensajes recientes.
- Pendiente de validar en la cuenta real: formato del link directo al contacto/conversacion en Grow Level.

n8n:

- Orquestador de webhooks, reintentos, alertas y workflows humanos.
- Puede llamar a HighLevel, WhatsApp Business Cloud, LLM y backend por HTTP.
- Puede manejar MVP sin frontend completo.

Backend FastAPI:

- Debe guardar estado canonico, auditoria, scoring y configuracion.
- Debe exponer endpoints internos para n8n.
- Debe ser la fuente de verdad del sistema, no n8n.

WhatsApp Business:

- Viable para alertas 1:1 al closer.
- Viable para flujo closer -> account manager si se usa un numero autorizado.
- No asumir soporte directo de grupos en API estandar.

Vector database:

- MVP recomendado: `pgvector` sobre Postgres si se quiere minimizar infraestructura.
- Alternativas futuras: Qdrant, Pinecone, Supabase Vector, Chroma.

## Seguridad, privacidad y auditoria

Principios:

- Minimizar datos personales.
- Separar datos por cliente.
- Encriptar tokens o moverlos a secret manager antes de produccion.
- Versionar prompts y reglas.
- Loguear decisiones sin imprimir secretos.
- Registrar eventos idempotentes con `external_event_id`.
- Permitir opt-out y respetar DND/consentimiento.
- No automatizar acciones criticas sin aprobacion humana.
- No suplantar al account manager; el canal debe ser autorizado y auditable.

## Riesgos principales

- Acceso real de Grow Level puede variar por plan, permisos, marketplace app o private integration.
- El link directo a conversacion/contacto debe validarse en la UI real de Grow Level.
- WhatsApp grupos no es una capacidad segura para asumir con API estandar.
- Los precios historicos pueden inducir respuestas incorrectas.
- La calidad del historico puede ser irregular: mensajes incompletos, audios, adjuntos, duplicados.
- Los webhooks pueden llegar duplicados o fuera de orden.
- Un LLM puede clasificar mal si no hay estructura y evaluacion.
- Sin auditoria, sera dificil justificar por que un lead fue marcado como caliente.

## Decisiones pendientes

- Cuentas/subcuentas reales de Grow Level que entran al piloto.
- Metodo de autenticacion: private integration token por subcuenta o OAuth app.
- Canal oficial para WhatsApp Business: Meta Cloud API directo, n8n node o BSP.
- Como se construye el link directo a contacto/conversacion.
- Campos obligatorios de calificacion por vertical/cliente.
- Umbrales de score y SLA por closer.
- Quien aprueba source of truth y knowledge base.
- Si el account manager aprueba manualmente escalaciones al grupo del cliente durante MVP.
- Retencion de datos y politica de anonimizar historico.
