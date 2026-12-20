# Backend - API de Capsule Future Store

API REST de la tienda de coleccionables Capsule Future Store. Gestiona productos, categorías y usuarios, y proporciona registro e inicio de sesión con access tokens y refresh tokens.

## Tecnologías

- Node.js y Express 5
- MongoDB y Mongoose
- JSON Web Token (`jsonwebtoken`)
- `bcrypt` para verificar contraseñas almacenadas como hash
- Docker Compose para ejecutar MongoDB en desarrollo

## Funcionalidades

- Operaciones CRUD de productos y categorías.
- Búsqueda, ordenación y paginación en las listas de categorías y usuarios. El límite por defecto es 10 y el máximo es 50.
- Registro de usuarios mediante `/registro` o `/register`. El servicio valida los campos y exige una contraseña de al menos 12 caracteres.
- Inicio de sesión con access token de 15 minutos y refresh token de 7 días.
- Rotación de refresh tokens. La API guarda su hash, marca los tokens usados y revoca la familia de la sesión si detecta que se reutiliza uno.
- Cierre de sesión que revoca los tokens activos de la sesión.
- Ruta protegida `/api/users/me`, que requiere `Authorization: Bearer <accessToken>`.
- Baja lógica de usuarios: `DELETE /api/users/:id` cambia `active` a `false` sin borrar el registro.
- Middleware centralizado para devolver errores JSON con estados HTTP y códigos coherentes.

## Rutas principales

| Ruta | Métodos | Descripción |
| --- | --- | --- |
| `/` | `GET` | Comprueba que la API está en marcha. |
| `/api/products` | `GET`, `POST` | Lista o crea productos. |
| `/api/products/:id` | `GET`, `PUT`, `DELETE` | Consulta, actualiza o elimina un producto. |
| `/api/categories` | `GET`, `POST` | Lista o crea categorías. |
| `/api/categories/:id` | `GET`, `PUT`, `DELETE` | Consulta, actualiza o elimina una categoría. |
| `/api/users/registro` y `/api/users/register` | `POST` | Registra una cuenta. |
| `/api/users/login` | `POST` | Comprueba las credenciales y devuelve los dos tokens de sesión. |
| `/api/users/refresh` | `POST` | Valida y rota el refresh token recibido. |
| `/api/users/logout` | `POST` | Revoca la sesión asociada al refresh token recibido. |
| `/api/users/me` | `GET` | Devuelve el identificador y el rol del usuario autenticado. |
| `/api/users` | `GET`, `POST` | Lista o crea usuarios desde una conexión local de desarrollo. |
| `/api/users/:id` | `GET`, `PUT`, `DELETE` | Consulta, actualiza o desactiva usuarios desde una conexión local de desarrollo. |

Las rutas de productos y categorías no tienen actualmente un middleware de autenticación. Las operaciones CRUD de usuarios sí están limitadas por `localOnly`: solo aceptan conexiones de loopback y se bloquean cuando `NODE_ENV` es `production`. Registro, login, refresh, logout y `/me` se declaran antes de ese middleware.

### Parámetros de lista

`GET /api/categories` y `GET /api/users` aceptan `active`, `name`, `sort`, `page` y `limit`. La respuesta incluye `data` y los metadatos de `pagination`. En productos, `GET /api/products` devuelve la lista sin esos parámetros de paginación.

### Ejemplos de cuerpos

Registro (`POST /api/users/register`):

```json
{
  "name": "Nombre de usuario",
  "email": "usuario@ejemplo.com",
  "password": "una-clave-de-al-menos-12"
}
```

Renovar o cerrar una sesión (`POST /api/users/refresh` o `/api/users/logout`):

```json
{
  "refreshToken": "<refresh-token>"
}
```

## Ejecución local

Requisitos: Node.js con npm y MongoDB local, o Docker para ejecutar MongoDB con el archivo Compose del proyecto.

Desde la carpeta `backend`, inicia MongoDB:

```bash
docker compose -f docker/docker-compose.yml up -d
```

Crea `api/.env` con la URI de MongoDB, el puerto de la API y una clave secreta larga. El servicio admite `JWT_SECRET` como clave común; también puede recibir `JWT_ACCESS_SECRET` y `JWT_REFRESH_SECRET` por separado. No subas el archivo `.env` al repositorio.

```env
PORT=3000
MONGO_URI=mongodb://<usuario>:<contraseña>@localhost:<puerto>/<base-de-datos>?authSource=admin
JWT_SECRET=<secreto-largo-y-aleatorio>
```

Instala las dependencias e inicia la API:

```bash
cd api
npm install
npm run dev
```

La API estará disponible en `http://localhost:3000`. Para detener MongoDB y conservar los datos, vuelve a la carpeta `backend` y ejecuta:

```bash
docker compose -f docker/docker-compose.yml down
```

## Postman y documentación

En la carpeta `postman` están la [colección `Ecommerce API`](postman/Ecommerce%20API.postman_collection.json) y el [entorno `Ecommerce Local`](postman/Ecommerce%20Local.postman_environment.json). La carpeta `docs/` contiene la [guía del flujo de registro y login](docs/guia-defensa-registro-login.md) y la documentación de [validaciones y errores](docs/validacions-errors.md).

## Estructura

```text
api/src/
  config/        conexión con MongoDB
  controllers/   respuestas HTTP
  middleware/    autenticación, acceso local y errores
  models/        esquemas de Mongoose
  routes/        rutas de productos, categorías y usuarios
  services/      lógica de negocio y autenticación por tokens
  utils/         filtros, ordenación y paginación
docker/          configuración local de MongoDB
docs/            documentación técnica
postman/         colección y entorno de pruebas manuales
```

El frontend se mantiene en un repositorio separado y reenvía las peticiones `/api` a esta API durante el desarrollo.
