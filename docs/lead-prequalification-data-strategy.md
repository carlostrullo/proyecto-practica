# Lead Prequalification Data Strategy

Fecha de contexto: 2026-06-04

Este documento define como usar el historico de conversaciones sin confundir informacion historica con informacion vigente.

## Objetivo

Usar aproximadamente un ano de conversaciones historicas para:

- Entender preguntas frecuentes.
- Detectar objeciones comunes.
- Identificar patrones de leads calientes, tibios, frios y no calificados.
- Mejorar prompts y reglas.
- Construir una base RAG.
- Crear datasets evaluables.
- Decidir con datos si conviene fine-tuning o modelo local.

No usar el historico como fuente definitiva de:

- Precios actuales.
- Promociones vigentes.
- Condiciones comerciales.
- Garantias.
- Disponibilidad.
- Politicas.
- Promesas de resultado.

## Extraccion del historico

Fuentes posibles:

- Export nativo de Grow Level/GoHighLevel si esta disponible.
- API de conversaciones/mensajes por `locationId`.
- Reportes CSV o descarga manual.
- Webhooks historicos si existen logs previos.

Datos minimos por conversacion:

- `client_id`
- `location_id`
- `contact_id`
- `conversation_id`
- `message_id`
- `direction`
- `channel`
- `sender_type`
- `timestamp`
- `body`
- `attachments_metadata`
- `opportunity_id`
- `stage`
- `status`
- `assigned_user`
- `tags`
- `appointment_created`
- `closed_won`
- `closed_lost`
- `lost_reason`

Recomendacion:

- Extraer primero una muestra de 100 a 300 conversaciones para validar estructura.
- Despues hacer extraccion completa por lotes con cursor/paginacion.
- Guardar el raw export en un storage restringido y el dataset limpio en tablas de trabajo.

## Limpieza

Pasos:

1. Unificar formato de fechas y zona horaria.
2. Ordenar mensajes por conversacion y timestamp.
3. Eliminar duplicados por `message_id` o hash estable.
4. Separar mensajes del lead, closer, automatizaciones y sistema.
5. Remover mensajes vacios o irrelevantes.
6. Normalizar telefonos.
7. Detectar audios/imagenes/documentos como metadata si no hay transcripcion.
8. Marcar mensajes generados por automatizaciones anteriores.
9. Segmentar conversaciones por sesiones si hay pausas largas.
10. Identificar resultado comercial si existe: agenda, show, cierre, perdida, no respuesta.

Campos derivados:

- `first_response_time`
- `lead_response_count`
- `closer_response_count`
- `conversation_duration`
- `appointment_requested`
- `appointment_booked`
- `price_asked`
- `urgent_language_detected`
- `objections`
- `faq_candidates`
- `qualification_fields`

## Anonimizacion

Antes de usar datos para analisis, embeddings o fine-tuning:

- Reemplazar nombres por tokens: `LEAD_NAME_001`.
- Reemplazar telefonos por `PHONE_HASH`.
- Reemplazar emails por `EMAIL_HASH`.
- Reemplazar direcciones, documentos, IDs y datos medicos/financieros si aparecen.
- Mantener una llave separada y protegida si se necesita trazabilidad interna.
- No subir adjuntos sensibles a proveedores externos sin revision.
- Guardar hashes con salt por ambiente.

Datos que normalmente se pueden conservar:

- Intencion comercial.
- Objecion.
- Categoria de pregunta.
- Resultado de conversacion.
- Timing.
- Presupuesto en rangos, no valor exacto si es sensible.

## Estructuracion de conversaciones

Crear un objeto por conversacion:

```json
{
  "conversation_id": "external-id",
  "client_id": 1,
  "vertical": "salud",
  "messages": [],
  "outcome": "appointment_booked",
  "labels": {
    "temperature": "caliente",
    "main_need": "valoracion",
    "urgency": "alta",
    "budget_fit": "unknown",
    "authority": "self",
    "objections": ["precio"],
    "faq_topics": ["ubicacion", "precio", "agenda"]
  }
}
```

Usos:

- RAG: chunks con metadata.
- Scoring: dataset etiquetado.
- Prompt evaluation: casos de prueba.
- Knowledge mining: candidatos de FAQ.

## Etiquetado

Etiquetas recomendadas:

- Temperatura: caliente, tibio, frio, no calificado.
- Resultado: agendado, respondio, no respondio, cerrado, perdido, no apto.
- Senales: pide precio, pide agenda, urgencia alta, compara opciones, objecion precio, objecion confianza, objecion tiempo.
- Campos de calificacion: dolor, urgencia, presupuesto, autoridad, timing, encaje.
- Calidad: conversacion completa, incompleta, ruido, automatizacion.

Proceso:

1. Etiquetado automatico inicial con LLM.
2. Revision humana de muestra.
3. Ajuste de guia de etiquetado.
4. Segundo pase automatico.
5. Auditoria de calidad.

Metas minimas:

- 300 conversaciones etiquetadas para baseline.
- 50 conversaciones reservadas como test set.
- Matriz de confusion por categoria.

## Deteccion de FAQ

Metodo:

- Extraer preguntas del lead.
- Agrupar semanticamente por embeddings.
- Contar frecuencia por tema.
- Marcar si la respuesta depende de informacion vigente.
- Crear candidatos de FAQ.
- Requerir aprobacion humana antes de publicar.

Categorias:

- Precio.
- Ubicacion.
- Horarios.
- Disponibilidad.
- Garantia.
- Proceso.
- Requisitos.
- Duracion.
- Formas de pago.
- Resultados esperados.

Regla:

- FAQ sensibles no se responden desde historico; se vinculan al source of truth.

## Deteccion de objeciones

Objeciones comunes:

- Precio.
- Falta de tiempo.
- Desconfianza.
- Necesita consultarlo.
- Ya compro/ya eligio.
- No entiende el servicio.
- Miedo al resultado.
- Ubicacion/distancia.
- Disponibilidad.

Salida esperada:

- Objecion detectada.
- Evidencia textual.
- Intensidad.
- Respuesta historicamente efectiva.
- Requiere validacion vigente: si/no.

## Construccion de RAG

Fuentes para RAG:

- FAQ aprobadas.
- Scripts comerciales aprobados.
- Objeciones y respuestas aprobadas.
- Informacion operativa estable.
- Conversaciones historicas anonimizadas con metadata.

No incluir como autoridad:

- Precios antiguos.
- Promociones vencidas.
- Condiciones comerciales no aprobadas.
- Promesas hechas una vez sin aprobacion.

Metadata por chunk:

- `client_id`
- `source_type`
- `source_id`
- `approved`
- `sensitive`
- `valid_from`
- `valid_until`
- `topic`
- `outcome`
- `confidence`
- `created_by`
- `approved_by`

Chunking:

- Para FAQ: una pregunta/respuesta por chunk.
- Para conversaciones: fragmentos de 3 a 8 turnos con resumen contextual.
- Para politicas: secciones pequenas con vigencia.

## Source of truth vigente

Crear repositorio separado para informacion actual:

- Precios.
- Promociones.
- Condiciones.
- Garantias.
- Disponibilidad.
- Politicas.
- Requisitos.

Cada entrada debe tener:

- Cliente.
- Tipo.
- Texto aprobado.
- Fecha de inicio.
- Fecha de vencimiento si aplica.
- Aprobador.
- Estado: draft, approved, expired.
- Sensibilidad.

Regla de respuesta:

- Si la pregunta toca informacion sensible y no hay entrada aprobada vigente, escalar.
- Si el historico contradice la fuente vigente, gana la fuente vigente.

## Fine-tuning

No recomendado para MVP.

Cuando si evaluarlo:

- Hay al menos 1.000 conversaciones limpias y etiquetadas.
- Las categorias son estables.
- El prompt + reglas + RAG no alcanzan calidad suficiente.
- Se busca reducir costo/latencia en clasificacion repetitiva.

Casos aptos:

- Clasificar temperatura de lead.
- Detectar objeciones.
- Extraer campos estructurados.
- Predecir probabilidad de agendamiento.

Casos no aptos:

- Responder precios actuales.
- Responder politicas cambiantes.
- Decidir condiciones especiales.
- Reemplazar source of truth.

Metricas para decidir:

- Precision por categoria.
- Recall de leads calientes.
- Falsos positivos de leads calientes.
- Falsos negativos de leads calientes.
- Costo por 1.000 conversaciones.
- Latencia promedio.
- Tasa de escalamiento correcto.
- Tasa de respuestas con fuente valida.

## Modelo local y PC gamer

Uso recomendado futuro:

- Clasificacion barata offline.
- Extraccion de etiquetas sobre historico.
- Experimentacion de embeddings locales.
- Evaluacion de privacidad/costo.

No recomendado al inicio para:

- Conversacion en produccion.
- Respuestas comerciales sensibles.
- Flujos que requieren alta trazabilidad de calidad.

Condiciones para probar:

- Dataset anonimo.
- Baseline con LLM API.
- Pruebas reproducibles.
- Medicion de VRAM, latencia, costo electrico/operativo.
- Procedimiento de rollback.

## Evaluacion continua

Metricas operativas:

- Tiempo desde lead inbound hasta alerta al closer.
- Tiempo desde alerta hasta respuesta del closer en Grow Level.
- Porcentaje de leads calientes atendidos.
- Tasa de agendamiento por categoria.
- Tasa de cierre por categoria.
- Numero de alertas por closer/dia.
- Ruido: alertas que closer considera no utiles.

Metricas IA:

- Exactitud del score vs resultado real.
- Recall de leads calientes.
- Precision de objeciones.
- Respuestas escaladas correctamente.
- Respuestas bloqueadas por falta de fuente.
- Alucinaciones detectadas.

Metricas de knowledge base:

- Nuevas FAQ candidatas por semana.
- FAQ aprobadas.
- FAQ rechazadas.
- Entradas vencidas.
- Consultas sin respuesta.

## Ciclo de mejora

Semanal:

- Revisar leads alertados.
- Revisar falsos positivos y falsos negativos.
- Ajustar umbrales.
- Aprobar/rechazar FAQ candidatas.
- Actualizar source of truth.

Mensual:

- Recalcular metricas contra resultados reales.
- Actualizar guia de etiquetado.
- Evaluar costo y latencia.
- Decidir si se avanza hacia fine-tuning/modelo local.

## Retencion y privacidad

Recomendacion inicial:

- Mensajes normalizados: retencion segun necesidad comercial y legal.
- Payload crudo: retencion corta o desactivar en produccion.
- Datos anonimizados: retencion mayor para evaluacion.
- Tokens y credenciales: nunca en logs.
- Acceso por rol: closer, account manager, admin.

Pendiente:

- Definir politica formal de retencion por cliente.
- Definir consentimiento y opt-out.
- Definir si el cliente autoriza uso de conversaciones anonimizadas para mejora del sistema.
