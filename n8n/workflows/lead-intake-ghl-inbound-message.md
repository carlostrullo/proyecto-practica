# lead-intake-ghl-inbound-message

Workflow MVP para conectar Grow Level/GoHighLevel con el backend de precalificacion.

Estado: diseno operativo. No contiene credenciales reales.

## Flujo

1. Nodo Webhook de n8n recibe evento desde Grow Level o desde un workflow interno de Grow Level.
2. n8n agrega `client_id` del cliente piloto.
3. n8n envia el payload al backend:

```http
POST http://backend:8000/api/v1/leads/webhooks/ghl/inbound-message?client_id={{client_id}}
Content-Type: application/json
X-Altinea-Webhook-Secret: {{LEAD_WEBHOOK_SHARED_SECRET}}
```

4. Backend normaliza contacto, conversacion y mensaje.
5. Backend guarda el evento en modo `dry_run`.
6. n8n puede registrar la respuesta o notificar errores operativos.

## Payload recomendado

```json
{
  "event": {
    "locationId": "GHL_LOCATION_ID",
    "contactId": "contact-id",
    "conversationId": "conversation-id",
    "messageId": "message-id",
    "fullName": "Nombre del lead",
    "phone": "+573000000000",
    "email": "lead@example.com",
    "body": "Mensaje entrante del lead",
    "type": "TYPE_SMS",
    "direction": "inbound",
    "dateAdded": "2026-06-05T12:00:00Z",
    "tags": ["facebook-lead"]
  }
}
```

## Reglas MVP

- No enviar WhatsApps al closer todavia.
- No responder al lead todavia.
- No actualizar estados criticos en Grow Level todavia.
- Mantener `LEAD_AGENT_DRY_RUN=true`.
- Si el webhook no trae `client_id`, n8n debe agregarlo.

## Siguiente workflow

Despues de validar ingestion y datos reales, crear:

- `lead-score-and-alert-whatsapp.md`
- `lead-knowledge-bridge-account-manager.md`
