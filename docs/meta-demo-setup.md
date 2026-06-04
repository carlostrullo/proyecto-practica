# Meta Demo Setup

Esta guia deja lista la conexion interna de Meta para el demo de la practica.

## 1. Configuracion en Meta

1. Entra a `https://developers.facebook.com/` con la cuenta que administrara las cuentas publicitarias.
2. Crea una app nueva.
3. Selecciona un tipo de app orientado a negocio.
4. Dentro de la app agrega estos productos:
   - `Facebook Login for Business`
   - `Marketing API`
5. En la configuracion de `Facebook Login for Business`, registra este callback:
   - `http://localhost:8000/api/v1/meta/oauth/callback`
6. Agrega `localhost` dentro de dominios permitidos si Meta lo solicita.
7. Crea una configuracion de login y guarda su `Configuration ID`.
8. Asegurate de solicitar estos permisos para el demo:
   - `ads_read`
   - `ads_management`
   - `business_management`
9. Copia estos valores desde Meta:
   - `App ID`
   - `App Secret`
   - `Configuration ID`

## 2. Variables de entorno

Completa estas variables en tu `.env`:

```env
APP_SECRET_KEY=change-this-secret
META_APP_ID=tu-app-id
META_APP_SECRET=tu-app-secret
META_REDIRECT_URI=http://localhost:8000/api/v1/meta/oauth/callback
META_LOGIN_CONFIG_ID=tu-configuration-id
META_GRAPH_API_VERSION=v24.0
META_SCOPES=["ads_read","ads_management","business_management"]
```

## 3. Migracion

Aplica la migracion nueva del backend para crear conexiones y cuentas publicitarias:

```bash
docker compose exec backend alembic upgrade head
```

## 4. Flujo recomendado del demo

1. Crea o edita un cliente.
2. Asigna el usuario responsable del cliente.
3. Configura el modo de reporte y el dia mensual.
4. Conecta Meta.
5. Importa las cuentas publicitarias.
6. Marca cuales cuentas quedan seleccionadas para ese cliente.

## 5. Endpoints utiles

Asignar usuario:

```http
PATCH /api/v1/clients/{client_id}/assignment
```

Configurar reporte:

```http
PATCH /api/v1/clients/{client_id}/report-settings
```

Ver estado de Meta para un cliente:

```http
GET /api/v1/clients/{client_id}/meta
```

Iniciar OAuth con Meta:

```http
POST /api/v1/clients/{client_id}/meta/oauth/start
```

Conexion manual con token:

```http
POST /api/v1/clients/{client_id}/meta/manual-connect
```

Reimportar cuentas:

```http
POST /api/v1/clients/{client_id}/meta/sync
```

Seleccionar cuentas del cliente:

```http
PATCH /api/v1/clients/{client_id}/meta/accounts
```

## 6. Plan B para el demo

Si el flujo OAuth no queda listo a tiempo, usa `manual-connect` con un `access_token` valido y continua el demo con la misma importacion de cuentas.
