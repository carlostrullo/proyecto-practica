# Altinea Reporting Platform

Base monorepo para una herramienta visual de reportes manuales y automáticos, pensada para crecer hacia autenticación, integración con Meta Ads, exportación profesional en PDF y automatizaciones con `n8n`.

## Stack base

- Backend: FastAPI + SQLAlchemy 2.x + PostgreSQL
- Frontend: React + Vite
- Orquestación: n8n
- Infra local/cloud-ready: Docker + Docker Compose

## Estructura

```text
backend/   API en Python, auth-ready y preparada para Alembic
frontend/  interfaz visual inicial en React
n8n/       espacio para workflows exportados
```

## Arranque local

1. Copia `.env.example` a `.env`.
2. Ejecuta `docker compose up --build`.
3. Abre:
   - Frontend: `http://localhost:3000`
   - Backend: `http://localhost:8000/docs`
   - n8n: `http://localhost:5678`

## Qué queda listo en este scaffold

- Backend con CORS, configuración central y utilidades base para auth.
- Modelo `User` inicial para soportar login más adelante.
- Frontend visual inicial para orientar el producto.
- Contenedores de `frontend`, `backend`, `postgres` y `n8n`.
- Variables centralizadas para ejecución local y despliegue.

## Próximos pasos recomendados

1. Implementar migraciones con Alembic y crear tabla `users`.
2. Construir login real con JWT y pantalla protegida.
3. Modelar `Client`, `AdAccount`, `ReportTemplate`, `ReportRun` y `ManualReportSection`.
4. Conectar el backend con Meta Ads.
5. Usar `n8n` para disparar sincronización, generación y entrega de reportes.
