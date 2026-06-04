# Setup local

## Stack actual

- Backend: FastAPI + SQLAlchemy 2.x + PostgreSQL
- Frontend: React + Vite
- Auth: Keycloak
- Gateway: Kong
- Mensajeria: RabbitMQ
- Orquestacion: n8n

## Arranque

1. Copia `.env.example` a `.env`.
2. Si ya levantaste una version anterior, elimina los volumenes o crea las bases `keycloak` y `n8n` manualmente.
3. Ejecuta `docker compose up --build`.

## Puertos

- Frontend: `http://localhost:3000`
- API via gateway: `http://localhost:8000/docs`
- Backend directo: `http://localhost:8100/docs`
- Keycloak: `http://localhost:8081`
- RabbitMQ: `http://localhost:15672`
- n8n: `http://localhost:5678`

## Credenciales iniciales

- Keycloak admin: `admin / admin`
- Usuarios demo del realm `altinea`:
  - `admin.altinea / Admin123!`
  - `analyst.altinea / Analyst123!`

## Flujo base

1. El frontend inicia sesion contra Keycloak.
2. El usuario recibe un bearer token.
3. React consume la API via Kong.
4. FastAPI valida el token con las JWKS del realm.
5. RabbitMQ queda listo para colas de generacion de reportes y notificaciones.
6. n8n puede orquestar sincronizacion, aprobaciones y entrega.
