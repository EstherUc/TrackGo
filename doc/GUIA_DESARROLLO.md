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
| Compilación (build) | `sudo docker compose exec backend npm run build` | `sudo docker compose exec frontend npm run build` |
| Lint | — | `sudo docker compose exec frontend npm run lint` |
| Tests | `sudo docker compose exec backend npm test` | — |
| Tests en modo watch | `sudo docker compose exec backend npm run test:watch` | — |
| Cobertura de tests | `sudo docker compose exec backend npm run test:coverage` | — |

**Ejecutar el `type-check` antes de subir cambios.** Comprueba los tipos sin arrancar la aplicación. Que el servidor arranque no significa que TypeScript no tenga errores.

Los scripts de tests del backend ya están configurados, pero falta crear los tests reales. Swagger y JSDoc también están pendientes de configurar.

### Desde Backend/ o Frontend/, trabajando en local (sin Docker para las comprobaciones)

Si se tiene Node.js 26 y npm instalados en el ordenador, se puede ejecutar `npm ci` desde la carpeta correspondiente para instalar sus dependencias locales.

| Acción | Desde `Backend/` | Desde `Frontend/` |
| --- | --- | --- |
| Instalar dependencias | `npm ci` | `npm ci` |
| **Type-check** | `npm run type-check` | `npm run type-check` |
| Build | `npm run build` | `npm run build` |
| Lint | — | `npm run lint` |
| Tests | `npm test` | — |

Para realizar estas comprobaciones en local sin cambiar de carpeta, también se puede usar desde la raíz:

```bash
npm --prefix Backend run type-check
npm --prefix Frontend run type-check
```

No hay `package.json` en la raíz. Los tests que necesiten la base de datos requerirán además una conexión a PostgreSQL. **Para arrancar la aplicación completa, usar Docker:** PostgreSQL no tiene publicado su puerto al ordenador por defecto y el backend local necesitaría una configuración adicional. No se recomienda iniciar dos servidores a la vez en el mismo puerto.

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
│   ├── middlewares/           # Autenticación, permisos y gestión de errores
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
│   ├── utils/                 # Funciones auxiliares reutilizables
│   ├── validators/            # Validaciones de entrada con Express Validator
│   └── index.ts               # Arranque y configuración de Express
├── test/                      # Tests con Vitest y Supertest
├── .dockerignore
├── Dockerfile
├── package.json
├── package-lock.json
└── tsconfig.json
```

Flujo de una petición: **routes → middlewares/validators → controllers → services → repositories → models → PostgreSQL**. Separar las consultas de la lógica de negocio y de las respuestas HTTP.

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
│   ├── router/                # Configuración de rutas con React Router DOM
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
| Middleware | `auth.middleware.ts` |
| Validador | `trip.validator.ts` |
| Tipos backend/frontend | `trip.types.ts` |
| Servicio frontend | `trip.service.ts` |
| Componente/página React | `TripCard.tsx`, `Login.tsx` |
| CSS Module | `TripCard.module.css` |
| Hook | `useAuth.ts` |
| Contexto React | `AuthContext.tsx` |
| Test | `trip.service.test.ts` |

- Usar TypeScript en ambos proyectos; `.tsx` si contiene JSX y `.ts` en el resto.
- `PascalCase` en componentes, páginas y clases de modelos; `camelCase` en funciones y variables; `snake_case` en las columnas SQL y atributos de los modelos existentes.
- Utilizar `import type` para importar exclusivamente tipos. Escribir comentarios útiles para que los compañeros entiendan el código.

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

- Ejecutar el `type-check` y las comprobaciones correspondientes a la funcionalidad.
- Revisar `git status` y los archivos que se van a subir. No subir `.env`, `node_modules`, `dist`, `coverage` ni credenciales.
- Si se han cambiado dependencias, incluir los cambios de `package.json` y `package-lock.json`.
- Trabajar desde una rama de tarea creada a partir de `dev`, no directamente sobre `main` o `dev`.
- Realizar una Pull Request hacia `dev` y solicitar revisión a un compañero.

---

Actualizar esta guía si el equipo acuerda nuevas convenciones o modifica algún comando.
