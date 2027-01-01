# Guía de desarrollo — TrackGo

Guía rápida para arrancar el proyecto, comprobar los cambios y mantener las mismas convenciones en todo el equipo.

## 1. Levantar el proyecto con Docker

Necesitamos Git, Docker y Docker Compose. Si trabajamos exclusivamente con Docker, no hace falta instalar las dependencias de Node.js en el ordenador: los Dockerfiles las instalan mediante `npm ci`.

> Los comandos de Docker de esta guía se ejecutan **desde la raíz de `TrackGo/`**, donde están `docker-compose.yml` y `.env`. En Ubuntu usamos `sudo` cuando es necesario. Si vuestra instalación de Docker no lo requiere, podéis omitirlo.

### Primera vez

```bash
git clone https://github.com/EstherUc/TrackGo.git
cd TrackGo
cp .env.example .env
```

Revisar los valores de `.env` y usar credenciales propias de desarrollo. Si ya existe el archivo, no sobrescribirlo. En PowerShell, el equivalente a `cp` es `Copy-Item`.

```bash
sudo docker compose up -d --build
sudo docker compose ps
```

| Servicio | URL con los puertos de ejemplo |
| --- | --- |
| Frontend | http://localhost:5173 |
| Backend (comprobar la API) | http://localhost:3000/health |
| pgAdmin | http://localhost:5051 |

La ruta `/health` debe devolver `{"message":"La API está funcionando"}`. El frontend puede estar vacío al principio porque `App.tsx` se ha dejado limpio.

### Comandos del día a día (desde la raíz)

| Acción | Comando |
| --- | --- |
| Levantar todos los servicios | `sudo docker compose up -d` |
| Reconstruir y levantar | `sudo docker compose up -d --build` |
| Ver servicios activos | `sudo docker compose ps` |
| Ver logs del backend | `sudo docker compose logs -f backend` |
| Ver logs del frontend | `sudo docker compose logs -f frontend` |
| Ver logs de PostgreSQL | `sudo docker compose logs postgres` |
| Reiniciar el backend | `sudo docker compose restart backend` |
| Reiniciar el frontend | `sudo docker compose restart frontend` |
| Parar los servicios | `sudo docker compose stop` |
| Parar y retirar contenedores | `sudo docker compose down` |

Node y Vite detectan los cambios del código automáticamente. No es necesario volver a ejecutar `npm run dev` dentro del contenedor: Docker ya lo ejecuta al arrancar. Para salir de `logs -f`, pulsar `Ctrl+C`.

**IMPORTANTE:** `docker compose down` conserva la base de datos. `docker compose down -v` elimina también el volumen `postgres_data` y todos sus datos. Utilizar `-v` únicamente si se quiere reinicializar voluntariamente la base de datos de desarrollo y no hay información que conservar. Los scripts SQL se ejecutan al inicializar un volumen vacío, no en cada arranque.

Si algún compañero añade o modifica dependencias, después de actualizar la rama sincronizar los contenedores:

```bash
sudo docker compose up -d --build --renew-anon-volumes backend frontend
```

Este comando renueva los volúmenes anónimos de dependencias de las aplicaciones, no el volumen nombrado de PostgreSQL. Subir siempre los cambios de `package.json` y `package-lock.json`. No forzar actualizaciones de dependencias sin acordarlo.

## 2. Comprobar el backend y frontend

### Desde la raíz, trabajando con Docker

Los servicios deben estar levantados.

| Qué comprobar | Backend | Frontend |
| --- | --- | --- |
| **TypeScript (type-check)** | `sudo docker compose exec backend npm run type-check` | `sudo docker compose exec frontend npm run type-check` |
| **TypeScript de los tests** | `sudo docker compose exec backend npm run type-check:tests` | — |
| Compilación (build) | `sudo docker compose exec backend npm run build` | `sudo docker compose exec frontend npm run build` |
| Lint | — | `sudo docker compose exec frontend npm run lint` |

**Ejecutar el `type-check` antes de subir cambios.** Comprueba los tipos sin arrancar la aplicación. Que el servidor arranque no significa que TypeScript no tenga errores.

El comando `type-check:tests` comprueba los tipos del backend y de los tests con su configuración independiente (`Backend/test/tsconfig.json`), sin generar archivos JavaScript. Vitest ejecuta los tests, pero no sustituye al `type-check`.

### Tests automatizados (desde la raíz, con Docker)

El backend dispone de tests con Vitest: pruebas unitarias de los modelos, asociaciones, validadores, repositorios, servicios y controladores; pruebas HTTP de rutas y middlewares con Supertest; y pruebas de integración con PostgreSQL.

| Acción | Comando |
| --- | --- |
| Ejecutar todos los tests | `sudo docker compose exec backend npm test` |
| Tests de modelos | `sudo docker compose exec backend npm test -- test/models` |
| Tests de integración | `sudo docker compose exec backend npm test -- test/integration` |
| Tests de middlewares | `sudo docker compose exec backend npm test -- test/middlewares` |
| Tests de servicios de Trips | `sudo docker compose exec backend npm test -- test/services/trips` |
| Tests de rutas de Trips | `sudo docker compose exec backend npm test -- test/routes/trips` |
| Tests de integración de Trips | `sudo docker compose exec backend npm test -- test/integration/trips` |
| Ejecutar un único archivo (ejemplo) | `sudo docker compose exec backend npm test -- test/models/trip.test.ts` |
| Tests en modo watch | `sudo docker compose exec backend npm run test:watch` |
| Cobertura de tests | `sudo docker compose exec backend npm run test:coverage` |

Los tests de modelos realizan las validaciones en memoria. Los tests unitarios de lógica y las pruebas HTTP aisladas utilizan datos de prueba, mocks o aplicaciones Express de prueba con Supertest, según la capa. Los tests del middleware de validación también comprueban directamente la delegación de peticiones y errores mediante `next()`. Los tests de integración con la base de datos necesitan PostgreSQL levantado y el catálogo de municipios inicializado. Los datos de prueba se aíslan mediante transacciones con rollback o mediante la creación y posterior limpieza de registros de prueba, según la operación. Usar únicamente la base de datos local de desarrollo, nunca producción. Las secuencias de identificadores pueden avanzar aunque se haga rollback o se eliminen los registros.

No es necesario reconstruir Docker al añadir o modificar tests ni ejecutar `npm run build` para probarlos. Swagger y JSDoc siguen pendientes de configurar.

### Desde Backend/ o Frontend/, trabajando en local (sin Docker para las comprobaciones)

Si se tiene Node.js 26 y npm instalados en el ordenador, se puede ejecutar `npm ci` desde la carpeta correspondiente para instalar sus dependencias locales.

| Acción | Desde `Backend/` | Desde `Frontend/` |
| --- | --- | --- |
| Instalar dependencias | `npm ci` | `npm ci` |
| **Type-check** | `npm run type-check` | `npm run type-check` |
| **Type-check de tests** | `npm run type-check:tests` | — |
| Build | `npm run build` | `npm run build` |
| Lint | — | `npm run lint` |
| Tests | `npm test` | — |

Para realizar estas comprobaciones en local sin cambiar de carpeta, también se puede usar desde la raíz:

```bash
npm --prefix Backend run type-check
npm --prefix Backend run type-check:tests
npm --prefix Frontend run type-check
```

No hay `package.json` en la raíz. Los tests del backend requieren configurar las variables de entorno, y los de integración necesitan además una conexión a PostgreSQL. Por eso se recomienda ejecutarlos dentro de Docker. **Para arrancar la aplicación completa, usar Docker:** PostgreSQL no tiene publicado su puerto al ordenador por defecto y el backend local necesitaría una configuración adicional. No se recomienda iniciar dos servidores a la vez en el mismo puerto.

### Comprobar la base de datos

Entrar en pgAdmin desde `http://localhost:5051`. Iniciar sesión con `PGADMIN_EMAIL` y `PGADMIN_PASSWORD` del `.env`. Al registrar un servidor, utilizar `postgres` como host (es el nombre del servicio de Docker), puerto `5432` y los valores `POSTGRES_USER`, `POSTGRES_PASSWORD` y `POSTGRES_DB` del `.env`.

Las tablas están en **Databases → TrackGo → Schemas → public → Tables**. Consultar la documentación existente de [modelo de datos](modelosin_entrega_directa.md), [datos de prueba](datos_prueba.md) y [cálculo del precio](calculo_precio_reserva.md).

## 3. Estructura de carpetas

### Raíz

```text
TrackGo/
├── Backend/
├── Frontend/
├── doc/                       # Documentación del proyecto y esta guía
├── .env                       # Configuración local, no se sube a Git
├── .env.example               # Plantilla de variables
├── .gitignore
├── docker-compose.yml
└── LICENSE
```

### Backend

```text
Backend/
├── database/                  # Scripts SQL de tablas, municipios y datos iniciales
├── postman/                   # Colecciones de Postman para probar la API
├── src/
│   ├── config/                # Conexión a BD y variables de entorno
│   ├── controllers/           # Gestionan peticiones y respuestas HTTP
│   ├── docs/                  # Documentación de la API (Swagger)
│   ├── middlewares/           # Autenticación, permisos, validación y gestión de errores
│   │   ├── isAuthenticated.middleware.ts
│   │   ├── authorizeRole.middleware.ts
│   │   ├── requireVerification.middleware.ts
│   │   ├── error.middleware.ts
│   │   └── validation.middleware.ts
│   ├── models/                # Modelos Sequelize y asociaciones
│   │   ├── booking.model.ts
│   │   ├── location.model.ts
│   │   ├── trip.model.ts
│   │   ├── user.model.ts
│   │   └── models.ts
│   ├── repositories/          # Consultas y operaciones con la base de datos
│   ├── routes/                # Endpoints y enrutador principal (router.ts)
│   ├── services/              # Lógica de negocio: precios, capacidad, estados...
│   ├── types/                 # Tipos e interfaces compartidos
│   ├── utils/                 # Funciones y clases auxiliares reutilizables
│   │   └── HttpError.ts
│   ├── validators/            # Validaciones de entrada con Express Validator
│   └── index.ts               # Arranque y configuración de Express
├── test/                      # Tests automatizados con Vitest
│   ├── models/                # Tests unitarios de modelos y asociaciones
│   ├── validators/            # Tests de validación de datos
│   ├── repositories/          # Tests de consultas y operaciones de repositorio
│   ├── services/              # Tests de lógica de negocio
│   ├── controllers/           # Tests de controladores
│   ├── routes/                # Tests HTTP de rutas
│   ├── integration/           # Tests de integración con PostgreSQL
│   ├── middlewares/           # Tests de middlewares HTTP
│   │   ├── error.middleware.test.ts
│   │   └── validation.middleware.test.ts
│   └── tsconfig.json          # Configuración de TypeScript de los tests
├── .dockerignore
├── Dockerfile
├── package.json
├── package-lock.json
└── tsconfig.json
```

Flujo de una petición: **routes → middlewares/validators → controllers → services → repositories → models → PostgreSQL**. Separar las consultas de la lógica de negocio y de las respuestas HTTP.

#### Organización de los tests de Trips

Los tests de Trips se agrupan por capa y por operación, sin modificar la organización de los demás módulos.

| Carpeta (dentro de `Backend/test/`) | Qué comprueba |
|---|---|
| `models/` | Modelos y asociaciones. |
| `validators/trips/` | Datos de publicación, consulta, edición y cancelación. |
| `repositories/trips/` | Publicación, consulta, edición y actualización de estados. |
| `services/trips/` | Reglas de negocio por operación; edición separada también por restricciones de reservas y capacidad. |
| `controllers/trips/` | Entrada validada y respuestas de cada operación. |
| `routes/trips/` | Autenticación, permisos, validación y flujo HTTP. |
| `integration/trips/` | Persistencia real, transacciones y concurrencia. |

Ejemplo: `services/trips/publication.test.ts`. Los tests de integración utilizan el sufijo `.integration.test.ts`. Los archivos auxiliares (`helpers.ts`, `mocks.ts`, `fixtures.ts`, según la capa) contienen código reutilizable para las pruebas, no tests independientes.

### Frontend

```text
Frontend/
├── public/
│   └── favicon.webp           # Icono de la pestaña del navegador
├── src/
│   ├── assets/
│   │   ├── icons/             # Iconos gráficos
│   │   ├── images/            # Imágenes de la aplicación
│   │   └── logos/             # Identidad visual (trackgo-logo.webp)
│   ├── components/            # Componentes React reutilizables
│   ├── context/               # Estado compartido mediante React Context
│   ├── hooks/                 # Hooks personalizados
│   ├── layouts/               # Estructuras comunes de las páginas
│   ├── pages/                 # Pantallas de la aplicación
│   ├── router/                # Configuración de rutas con React Router
│   ├── services/              # Peticiones HTTP al backend
│   ├── styles/
│   │   ├── style.css          # Estilos globales
│   │   └── variables.css      # Variables y colores corporativos
│   ├── types/                 # Interfaces y tipos de los datos de la API
│   ├── utils/                 # Funciones auxiliares
│   ├── App.tsx
│   └── main.tsx
├── .dockerignore
├── index.html
├── package.json
├── package-lock.json
├── tsconfig.app.json
├── tsconfig.json
├── tsconfig.node.json
└── vite.config.ts
```

Se muestran las carpetas y archivos principales. Los tipos del frontend no son modelos Sequelize: se definen en `types/` en función de las respuestas de la API.

### Organización de componentes y páginas

Cada componente o página tendrá su propia carpeta, con su archivo TSX y su CSS Module. Ejemplo de organización futura:

```text
components/
├── Navbar/
│   ├── Navbar.tsx
│   └── Navbar.module.css
└── TripCard/
    ├── TripCard.tsx
    └── TripCard.module.css

pages/
├── Home/
│   ├── Home.tsx
│   └── Home.module.css
└── Login/
    ├── Login.tsx
    └── Login.module.css
```

## 4. Convenciones de desarrollo

### Archivos `.gitkeep`

Git no versiona carpetas vacías. Por eso se ha añadido un `.gitkeep` en las carpetas que aún no contienen archivos de código.

**La primera persona que añada un archivo real a una carpeta debe eliminar el `.gitkeep` de esa carpeta e incluir la eliminación en el mismo commit.**

```text
Antes                        Después
controllers/                 controllers/
└── .gitkeep                 └── user.controller.ts
```

No eliminar los `.gitkeep` de las demás carpetas que sigan vacías.

### Nombres de archivos

| Tipo de archivo | Ejemplo |
| --- | --- |
| Modelo backend | `trip.model.ts` |
| Repositorio backend | `trip.repository.ts` |
| Servicio backend | `trip.service.ts` |
| Controlador backend | `trip.controller.ts` |
| Rutas | `trip.routes.ts` |
| Middleware | `isAuthenticated.middleware.ts` |
| Validador | `trip.validator.ts` |
| Tipos backend/frontend | `trip.types.ts` |
| Servicio frontend | `trip.service.ts` |
| Componente/página React | `TripCard.tsx`, `Login.tsx` |
| CSS Module | `TripCard.module.css` |
| Hook | `useAuth.ts` |
| Contexto React | `AuthContext.tsx` |
| Test | `test/services/trips/publication.test.ts` |

- Usar TypeScript en ambos proyectos; `.tsx` si contiene JSX y `.ts` en el resto.
- `PascalCase` en componentes, páginas y clases de modelos; `camelCase` en funciones y variables; `snake_case` en las columnas SQL y atributos de los modelos existentes.
- Escribir los nombres de las variables y funciones en inglés (por ejemplo, `availableTrips`, `createBooking`).
- Escribir los comentarios del código en español, de forma clara y útil para que los compañeros entiendan la lógica.
- Utilizar `import type` para importar exclusivamente tipos.

### Modelos, asociaciones y base de datos

Los cuatro modelos y todas las asociaciones ya están preparados. Desde los repositorios, importar solo los modelos necesarios **desde el archivo centralizado `models.ts`**:

```typescript
import { User, Trip } from "../models/models.ts";
```

| Modelo | Alias para `include` |
| --- | --- |
| User | `trips`, `bookings`, `reviewedCarriers`, `verifier` |
| Location | `originTrips`, `destinationTrips` |
| Trip | `carrier`, `origin`, `destination`, `bookings` |
| Booking | `trip`, `client` |

No modificar modelos, asociaciones o scripts SQL sin comentarlo con el equipo. Las tablas se crean mediante SQL: **no utilizar `connection.sync()`** para crearlas o modificarlas. No exponer `password_hash` ni secretos en las respuestas de la API. Acordar los datos que devuelven los endpoints entre backend y frontend.

### Gestión centralizada de errores

El backend dispone de un sistema común de gestión de errores:

- `utils/HttpError.ts`: clase para generar errores personalizados con un código HTTP y un mensaje.
- `middlewares/error.middleware.ts`: contiene `notFound` y `errorHandler`.
- `notFound`: gestiona las peticiones a rutas inexistentes.
- `errorHandler`: centraliza los errores personalizados, de Sequelize, de Express y los errores inesperados.

Para lanzar un error controlado desde un servicio, controlador o middleware, utilizar `HttpError`.

```typescript
import { HttpError } from "../utils/HttpError.ts";

// Comprobar que el viaje pertenece al transportista autenticado
if (trip.carrier_id !== carrierId) {
    throw new HttpError(403, "Solo puedes gestionar tus propios viajes");
}
```

Códigos HTTP habituales:

| Código | Significado |
| --- | --- |
| 400 | Datos incorrectos o petición no válida |
| 401 | Usuario no autenticado |
| 403 | Usuario sin permisos |
| 404 | Recurso o ruta no encontrada |
| 409 | Conflicto con los datos o el estado de un recurso |
| 413 | Tamaño de la petición superior al permitido |
| 415 | Formato o codificación no admitidos |
| 500 | Error interno del servidor |

Las respuestas gestionadas por el middleware de errores tendrán el siguiente formato JSON:

```json
{
    "error": "Solo puedes gestionar tus propios viajes"
}
```

- Lanzar los errores controlados mediante `throw new HttpError(...)`.
- No duplicar la gestión de errores en cada controlador.
- Si se captura un error mediante `try/catch` en un controlador y no se puede resolver, delegarlo mediante `next(error)`.
- No exponer detalles internos del servidor, consultas SQL ni información sensible al frontend.
- Registrar todas las rutas antes de `notFound` y mantener `errorHandler` siempre como último middleware en `index.ts`.

Los errores inesperados se registran en el servidor y devuelven un mensaje genérico al cliente. Si la respuesta HTTP ya se ha iniciado, el middleware delega el error en Express sin intentar enviar otra respuesta.

### Validación centralizada de peticiones

El backend utiliza Express Validator (`express-validator`) para comprobar los datos de entrada de las peticiones HTTP. Para evitar duplicar código entre las distintas funcionalidades, se dispone de un middleware común encargado de gestionar los resultados de las validaciones.

- `validators/`: contiene los validadores específicos de cada funcionalidad (usuarios, municipios, viajes, reservas...).
- `middlewares/validation.middleware.ts`: contiene la función reutilizable `validateRequest`.
- `utils/HttpError.ts`: permite generar el error HTTP correspondiente cuando los datos no son válidos.
- `middlewares/error.middleware.ts`: centraliza el envío de las respuestas de error mediante `errorHandler`.

**Cada funcionalidad debe definir sus propias reglas de validación, pero todas deben utilizar el middleware común `validateRequest` para gestionar sus resultados.**

#### Separación de responsabilidades

| Capa | Responsabilidad |
| --- | --- |
| Validator | Comprobar los datos de entrada: campos obligatorios, tipos, formatos, longitudes y rangos permitidos. |
| `validateRequest` | Recoger los errores de Express Validator y delegarlos al sistema centralizado de gestión de errores. |
| Controller | Gestionar la petición HTTP una vez superadas las validaciones. |
| Service | Comprobar las reglas de negocio y gestionar las operaciones de la funcionalidad. |
| `errorHandler` | Generar la respuesta HTTP correspondiente cuando se produce un error. |

Las validaciones de entrada no sustituyen a las comprobaciones de negocio. Por ejemplo, comprobar que un identificador es un entero positivo corresponde al validator, mientras que comprobar que el registro existe en la base de datos corresponde al service, utilizando el repository.

#### Funcionamiento del middleware común

La función `validateRequest`:

1. Recupera los resultados de las validaciones mediante `validationResult(req)`.
2. Comprueba si existen errores de validación.
3. Obtiene únicamente el primer error de cada campo.
4. Agrupa los mensajes de error, separándolos mediante punto y coma.
5. Si un mensaje no es una cadena de texto, utiliza el mensaje genérico `Hay datos que no son válidos`.
6. Si existen errores, genera un `HttpError` con código HTTP 400 y lo delega mediante `next(error)`.
7. Si no existen errores, ejecuta `next()` para continuar con la petición.

El middleware no envía directamente ninguna respuesta HTTP. Esta responsabilidad corresponde a `errorHandler`.

#### Ejemplo de creación de un validator

Cada funcionalidad tendrá su propio archivo dentro de `validators/`, siguiendo la convención de nombres del proyecto. Los siguientes ejemplos son ilustrativos, no archivos existentes del proyecto.

Ejemplo genérico de un validator en `validators/example.validator.ts`:

```typescript
import { body } from "express-validator";


// ---------------------- VALIDACIÓN DE DATOS -------------------- //

// Definir las reglas de validación de la petición
const createExampleValidator = [

    body("name")
        .isString()
        .withMessage("El nombre debe ser una cadena de texto")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("El nombre es obligatorio"),

    body("quantity")
        .isInt({ min: 1 })
        .withMessage("La cantidad debe ser un entero positivo")
];


export {
    createExampleValidator
};
```

El método `.bail()` permite detener las validaciones posteriores de una cadena cuando una comprobación anterior ha fallado. Utilizarlo cuando las siguientes validaciones dependan de que el dato tenga un tipo o formato determinado.

Los mensajes de validación deben escribirse en español y ser claros para el usuario. Tener en cuenta que `.isInt()` también puede aceptar cadenas que representan enteros; si se necesita exigir un número JSON o convertir el valor, definir esa regla explícitamente.

#### Utilización del middleware en las rutas

Desde el archivo de rutas correspondiente, importar el validator específico y el middleware común `validateRequest`.

Ejemplo genérico en `routes/example.routes.ts`:

```typescript
import { Router } from "express";

import { createExampleController } from "../controllers/example.controller.ts";
import { createExampleValidator } from "../validators/example.validator.ts";
import { validateRequest } from "../middlewares/validation.middleware.ts";


// ---------------------- RUTAS DE EJEMPLO -------------------- //

const exampleRouter = Router();

// Crear un recurso
exampleRouter.post(
    "/",
    createExampleValidator,
    validateRequest,
    createExampleController
);


export default exampleRouter;
```

**El orden de ejecución es importante:** primero se ejecutan las reglas de validación, después `validateRequest` y, únicamente si los datos son válidos, el controller.

En las rutas protegidas, registrar también los middlewares de autenticación y permisos antes de los validadores, cuando corresponda.

Flujo de una petición válida:

```text
Petición HTTP
    ↓
Autenticación y permisos (si corresponde)
    ↓
Validator específico
    ↓
validateRequest
    ↓
Controller
    ↓
Service
    ↓
Repository (si corresponde)
```

Flujo de una petición con errores de validación:

```text
Petición HTTP
    ↓
Autenticación y permisos (si corresponde)
    ↓
Validator específico
    ↓
validateRequest
    ↓
next(new HttpError(400, mensaje))
    ↓
errorHandler
    ↓
Respuesta HTTP 400
```

#### Formato de los errores de validación

Los errores de validación mantienen el mismo formato JSON que el resto de los errores de la API.

Ejemplo de respuesta con un campo incorrecto (HTTP 400):

```json
{
    "error": "El nombre es obligatorio"
}
```

Ejemplo de respuesta con varios campos incorrectos (HTTP 400):

```json
{
    "error": "El nombre es obligatorio; La cantidad debe ser un entero positivo"
}
```

De esta forma, el frontend recibe un formato de error común independientemente de la funcionalidad que esté utilizando.

#### Convenciones de validación

- Definir las reglas de validación de cada funcionalidad en su archivo `*.validator.ts`.
- Utilizar siempre `validateRequest` después de los validadores de Express Validator.
- No duplicar la función `validationResult(req)` ni su gestión de errores en cada validator.
- No enviar respuestas HTTP directamente desde los validadores.
- No duplicar la gestión de errores en los controllers.
- Utilizar `HttpError` para los errores controlados derivados de las reglas de negocio.
- Validar en el backend aunque los datos también se hayan validado en el frontend.
- No confiar únicamente en los datos recibidos desde el cliente.
- No incluir información sensible ni detalles internos del servidor en los mensajes de validación.

#### Tests del middleware de validación

El archivo `Backend/test/middlewares/validation.middleware.test.ts` contiene los tests comunes del middleware de validación.

Estos tests comprueban:

- Que las peticiones con datos válidos pueden continuar.
- Que los errores de validación generan una respuesta HTTP 400.
- Que se agrupan correctamente los errores de distintos campos.
- Que únicamente se devuelve el primer error de cada campo.
- Que se utiliza un mensaje genérico cuando el mensaje de error no es una cadena de texto.
- Que `next()` se ejecuta una única vez y sin argumentos cuando no existen errores.
- Que se delega un `HttpError` mediante `next(error)` una única vez cuando existen errores.

Para ejecutar únicamente estos tests desde la raíz del proyecto:

```bash
sudo docker compose exec backend npm test -- test/middlewares/validation.middleware.test.ts
```

Los tests comunes del middleware no sustituyen a los tests específicos de cada validator. Cada funcionalidad debe comprobar también sus propias reglas de validación.


### Estilos CSS y metodología BEM

Los estilos globales se cargan desde `main.tsx` mediante `styles/style.css`, que importa `variables.css`. Utilizar las variables ya definidas en lugar de repetir colores manualmente.

| Variable | Color |
| --- | --- |
| `--color-primary` | `#101E3B` |
| `--color-secondary` | `#ED414F` |
| `--color-primary-hover` | `#1E3154` |
| `--color-secondary-hover` | `#B92335` |
| `--color-background` | `#F5F7FA` |
| `--color-surface` | `#FFFFFF` |
| `--color-text` | `#101E3B` |
| `--color-text-secondary` | `#64748B` |
| `--color-text-light` | `#FFFFFF` |
| `--color-border` | `#E2E8F0` |

Los estilos específicos de cada componente y página estarán en su CSS Module. **Para nombrar las clases CSS utilizaremos BEM (Block, Element, Modifier)**, con nombres en minúsculas y palabras separadas por guiones:

- **Bloque:** `.trip-card` — componente independiente.
- **Elemento:** `.trip-card__title` — parte del bloque.
- **Modificador:** `.trip-card--featured` — variante o estado del bloque.

Ejemplo de `TripCard.module.css`:

```css
.trip-card {
    background-color: var(--color-surface);
    border: 1px solid var(--color-border);
}

.trip-card__title {
    color: var(--color-primary);
}

.trip-card--featured {
    border-color: var(--color-secondary);
}
```

Ejemplo de uso en `TripCard.tsx`:

```tsx
import styles from "./TripCard.module.css";

export default function TripCard() {
    return (
        <article className={`${styles["trip-card"]} ${styles["trip-card--featured"]}`}>
            <h2 className={styles["trip-card__title"]}>Viaje</h2>
        </article>
    );
}
```

Con CSS Modules utilizamos los corchetes para acceder a las clases BEM que contienen guiones. Los modificadores se añaden a la clase base; no la sustituyen.

El logo está en `src/assets/logos/trackgo-logo.webp` y el favicon en `public/favicon.webp`. Mantener la identidad visual común y comprobar el diseño responsive.

### Antes de subir cambios

- Ejecutar el `type-check` y las comprobaciones correspondientes a la funcionalidad. Si se ha modificado el backend o sus tests, ejecutar también `type-check:tests` y los tests afectados; comprobar todos los tests antes de integrar en `dev`.
- Revisar `git status` y los archivos que se van a subir. No subir `.env`, `node_modules`, `dist`, `coverage` ni credenciales.
- Si se han cambiado dependencias, incluir los cambios de `package.json` y `package-lock.json`.
- Trabajar desde una rama de tarea creada a partir de `dev`, no directamente sobre `main` o `dev`.
- Realizar una Pull Request hacia `dev` y solicitar revisión a un compañero.

---

Actualizar esta guía si el equipo acuerda nuevas convenciones o modifica algún comando.
