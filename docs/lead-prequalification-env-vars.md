# Lead Prequalification Env Vars

Fecha de contexto: 2026-06-04

Este documento lista variables de entorno necesarias para el Entregable 4. No se deben guardar valores reales en el repositorio.

## Variables existentes relevantes

El proyecto ya tiene variables para:

- `APP_NAME`
- `APP_ENV`
- `APP_DEBUG`
- `APP_SECRET_KEY`
- `API_V1_PREFIX`
- `BACKEND_CORS_ORIGINS`
- `BACKEND_DATABASE_URL`
- `AUTH_PROVIDER`
- `KEYCLOAK_*`
- `POSTGRES_*`
- `RABBITMQ_*`
- `N8N_*`
- `WEBHOOK_URL`
- `VITE_*`
- `META_*`

Estas pueden reutilizarse para autenticacion, base de datos, n8n y orquestacion.

## Grow Level / GoHighLevel

Variables propuestas:

```env
GHL_API_BASE_URL=https://services.leadconnectorhq.com
GHL_AUTH_MODE=private_token
GHL_PRIVATE_INTEGRATION_TOKEN=
GHL_OAUTH_CLIENT_ID=
GHL_OAUTH_CLIENT_SECRET=
GHL_OAUTH_REDIRECT_URI=
GHL_LOCATION_ID=
GHL_LOCATION_IDS=[]
GHL_LOCATION_INTEGRATIONS=[]
GHL_BUSINESS_ID=
GHL_WEBHOOK_SIGNING_SECRET=
GHL_WEBHOOK_ALLOWED_EVENT_TYPES=["InboundMessage","ContactCreate","ContactUpdate","OpportunityCreate","OpportunityStageUpdate"]
GHL_CONTACT_URL_TEMPLATE=
GHL_CONVERSATION_URL_TEMPLATE=
GHL_API_VERSION=2023-02-21
```

Notas:

- Para un MVP interno de una sola subcuenta, private integration token puede ser suficiente.
- `GHL_LOCATION_IDS` debe escribirse como arreglo JSON, por ejemplo `["location_1","location_2"]`. El token configurado debe tener acceso a cada subcuenta listada.
- Si cada subcuenta tiene su propio token, usar `GHL_LOCATION_INTEGRATIONS` como arreglo JSON: `[{"location_id":"location_1","token":"pit_..."},{"location_id":"location_2","token":"pit_..."}]`. Cuando esta variable existe, el backend la usa como fuente principal para decidir que subcuentas se pueden sincronizar.
- Para varias subcuentas o producto mas amplio, OAuth es mas adecuado.
- Se debe validar si Grow Level usa exactamente los mismos dominios, headers y permisos que HighLevel/LeadConnector.
- `GHL_CONTACT_URL_TEMPLATE` y `GHL_CONVERSATION_URL_TEMPLATE` deben definirse despues de validar la URL real en la UI.

Credenciales necesarias:

- Token privado o app OAuth.
- Location/sub-account ID.
- Permisos de contacts, conversations, messages, notes, tags, opportunities y webhooks.

## WhatsApp Business

Variables propuestas:

```env
WHATSAPP_PROVIDER=meta_cloud
WHATSAPP_API_BASE_URL=https://graph.facebook.com
WHATSAPP_GRAPH_API_VERSION=v24.0
WHATSAPP_BUSINESS_ACCOUNT_ID=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_WEBHOOK_VERIFY_TOKEN=
WHATSAPP_APP_SECRET=
WHATSAPP_CLOSER_ALERT_TEMPLATE_NAME=
WHATSAPP_CLOSER_ALERT_LANGUAGE=es
WHATSAPP_ACCOUNT_MANAGER_PHONE=
WHATSAPP_DEFAULT_COUNTRY_CODE=57
WHATSAPP_INTERNAL_ALERTS_ENABLED=true
WHATSAPP_GROUP_FLOW_ENABLED=false
```

Notas:

- Para alertas internas 1:1 al closer, usar WhatsApp Business Cloud o el nodo de n8n.
- Para mensajes iniciados por la empresa fuera de ventana de servicio puede requerirse plantilla aprobada.
- No activar `WHATSAPP_GROUP_FLOW_ENABLED` hasta validar proveedor autorizado y cumplimiento.

Credenciales necesarias:

- WABA ID.
- Phone number ID.
- Access token.
- App secret para validar webhooks si aplica.
- Numeros autorizados de closers y account managers.

## LLM y embeddings

Variables genericas propuestas:

```env
LLM_PROVIDER=openai
LLM_API_BASE_URL=
LLM_API_KEY=
LLM_CHAT_MODEL=
LLM_CLASSIFICATION_MODEL=
LLM_TEMPERATURE=0.2
LLM_TIMEOUT_SECONDS=30
LLM_MAX_RETRIES=2
EMBEDDINGS_PROVIDER=openai
EMBEDDINGS_MODEL=
EMBEDDINGS_API_KEY=
```

Notas:

- Mantener `temperature` baja para clasificacion y scoring.
- Exigir salida JSON estructurada.
- Versionar prompts en base de datos o archivos controlados.
- Evitar mandar datos personales innecesarios al proveedor.

## Modelo local futuro

Variables propuestas solo para fase futura:

```env
LOCAL_LLM_ENABLED=false
LOCAL_LLM_BASE_URL=http://host.docker.internal:11434
LOCAL_LLM_MODEL=
LOCAL_EMBEDDINGS_MODEL=
LOCAL_LLM_TIMEOUT_SECONDS=60
```

Notas:

- No recomendado para MVP.
- Usar solo despues de evaluar calidad, costo, latencia y privacidad.

## Framework de agentes

Recomendacion MVP: no introducir OpenClaw todavia. Usar n8n para orquestacion y backend FastAPI como fuente de verdad. Si mas adelante se necesita un framework de agentes, activar por configuracion.

```env
AGENT_FRAMEWORK=n8n_backend
AGENT_FRAMEWORK_ENABLED=true
OPENCLAW_ENABLED=false
OPENCLAW_BASE_URL=
OPENCLAW_API_KEY=
OPENCLAW_WORKSPACE_ID=
AGENT_TOOL_TIMEOUT_SECONDS=20
AGENT_REQUIRE_TOOL_APPROVAL_FOR_SENSITIVE_ACTIONS=true
```

Notas:

- `AGENT_FRAMEWORK=n8n_backend` significa: n8n orquesta, backend decide y audita.
- `OPENCLAW_ENABLED=false` debe mantenerse en MVP.
- Cualquier herramienta que envie mensajes, actualice CRM o consulte al cliente debe tener permisos y logs.

## Vector database

Opcion recomendada MVP con Postgres/pgvector:

```env
VECTOR_STORE_PROVIDER=postgres
VECTOR_DATABASE_URL=${BACKEND_DATABASE_URL}
VECTOR_SCHEMA=public
VECTOR_TABLE=knowledge_chunks
VECTOR_DIMENSIONS=
```

Alternativas futuras:

```env
QDRANT_URL=
QDRANT_API_KEY=
PINECONE_API_KEY=
PINECONE_INDEX=
CHROMA_URL=
```

Notas:

- Si se usa Postgres existente, se reduce infraestructura.
- Si el volumen crece, Qdrant o Pinecone pueden ser mas comodos.

## Source of truth

Variables propuestas:

```env
SOURCE_OF_TRUTH_PROVIDER=database
SOURCE_OF_TRUTH_REQUIRE_APPROVAL=true
SOURCE_OF_TRUTH_DEFAULT_TTL_DAYS=30
```

Fuentes posibles:

- Base de datos interna.
- Google Sheet aprobado por account manager.
- Documento versionado.
- CMS simple.

Regla:

- Precios, promociones, disponibilidad, garantias, politicas y condiciones vigentes deben venir de esta fuente, no del historico.

## n8n

Variables nuevas o a revisar:

```env
N8N_LEAD_INTAKE_WEBHOOK_PATH=lead-intake-ghl
N8N_CLOSER_ALERT_WORKFLOW_ID=
N8N_ACCOUNT_MANAGER_BRIDGE_WORKFLOW_ID=
N8N_WEBHOOK_SHARED_SECRET=
N8N_EXECUTIONS_DATA_PRUNE=true
N8N_EXECUTIONS_DATA_MAX_AGE=336
```

Notas:

- n8n debe recibir solo payload necesario.
- Los workflows exportados deben versionarse en `n8n/workflows/`.
- Las credenciales reales deben vivir en n8n credentials o secret manager, no en JSON exportado.

## Backend interno

Variables propuestas:

```env
LEAD_AGENT_ENABLED=true
LEAD_AGENT_DRY_RUN=true
LEAD_ALERT_SCORE_THRESHOLD=75
LEAD_ALERT_MIN_CONFIDENCE=0.7
LEAD_AGENT_DEFAULT_LOCALE=es-CO
LEAD_AGENT_TIMEZONE=America/Bogota
LEAD_AGENT_MAX_CONTEXT_MESSAGES=25
LEAD_AGENT_STORE_RAW_PAYLOADS=true
LEAD_AGENT_PII_REDACTION_ENABLED=true
LEAD_AGENT_AUDIT_LOG_ENABLED=true
LEAD_AGENT_PROMPT_VERSION=lead-prequal-v1
LEAD_AGENT_RULES_VERSION=lead-rules-v1
```

Notas:

- `LEAD_AGENT_DRY_RUN=true` en desarrollo para no enviar mensajes reales.
- En produccion, activar alertas solo despues de pruebas piloto.

## Ambientes

Desarrollo:

- Usar subcuenta sandbox.
- Usar numero de WhatsApp de prueba.
- `LEAD_AGENT_DRY_RUN=true`.
- Guardar payloads controlados para debugging.

Staging:

- Usar datos reales limitados y consentimiento interno.
- Activar alertas solo a usuarios de prueba.
- Validar idempotencia y reintentos.

Produccion:

- Secret manager.
- Tokens rotables.
- Logs sin PII innecesaria.
- Retencion definida.
- Alertas y acciones criticas con controles.
- Backups.

## Credenciales que se deben conseguir

- Grow Level/GoHighLevel private integration token u OAuth credentials.
- Location/sub-account ID del cliente piloto.
- Permisos para webhooks y API.
- WhatsApp Business Cloud credentials o BSP autorizado.
- Numero interno para alertas al closer.
- Numero/canal autorizado del account manager.
- LLM API key.
- Embeddings API key si aplica.
- Acceso exportable al historico de conversaciones.
- Lista de closers, telefonos internos y asignaciones por cliente.
- Fuente oficial vigente de precios/politicas por cliente.

## Variables que no deben existir en frontend

No exponer en `VITE_*`:

- Tokens de Grow Level.
- Tokens de WhatsApp.
- LLM API keys.
- Webhook secrets.
- App secrets.

El frontend solo deberia recibir datos ya procesados desde backend autenticado.
