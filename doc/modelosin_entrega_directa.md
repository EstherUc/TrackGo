# CargoMatch · Modelo de datos (versión final combinada)

Base de datos: **PostgreSQL**. Esta versión parte del modelo «V3 COMBINADO» que el equipo adoptó como final (`combinado/CargoMatch_Modelo_Base_de_Datos_Combinado.pdf`) y le añade los cambios acordados después: el campo `users.verified_by` y las reglas de solicitud, rechazo y cancelación de reservas.
Archivos: `diagrama.mmd` (fuente Mermaid), `diagrama_cargomatch.png` y `diagrama_cargomatch.svg`. La versión anterior (v3) está guardada en `v3_anterior/`.

**Total: 4 tablas y 40 campos** (users 9, locations 6, trips 15, bookings 10). El PDF tenía 44; se añade `users.verified_by` y se quitan los 5 campos de la entrega directa.

## Cambios respecto a la v3 anterior

Se mantienen tal cual las diferencias del PDF combinado frente a nuestra v3, porque el equipo las adoptó a propósito:

- **Municipios:** la tabla de ciudades pasa a ser `locations`: catálogo de **todos los municipios de España**, con código INE (`ine_code`) y **nombre oficial del INE**. Las claves en `trips` se llaman `origin_id` y `destination_id`.
- **Coordenadas obligatorias** en `locations` (`latitude`, `longitude`, DOUBLE PRECISION).
- **Estados de la reserva:** `pending`, `confirmed`, `rejected`, `cancelled`, `in_transit`, `delivered`.
- **Estados del viaje:** `published`, `in_transit`, `completed`, `cancelled`.
- **Sin copias de tarifas** en `bookings`: solo se guarda `total_price_cents`, fijado al solicitar.
- **Sin `cancelled_at` ni `cancelled_by`** en `bookings`.
- **Sin `verified_at`** y sin `updated_at` en `users`.
- Se quita `notifications`.
- `pickup_point`, `delivery_point` y `arrival_at` pasan a ser obligatorios.

Cambios añadidos sobre el PDF:

- **Añadido `users.verified_by`**: clave foránea a `users.id`, el administrador que verificó al transportista. Puede quedar vacío y solo se usa en transportistas.
- **Reglas nuevas de solicitud, rechazo y cancelación** (ver «Reglas de las reservas»).
- **Unidades enteras:** por decisión del equipo, el dinero se guarda en céntimos, los pesos en gramos y los volúmenes en litros, todos como INTEGER (ver «Unidades y redondeo»).
- **Sin entrega directa:** por decisión del equipo, se elimina la entrega directa (puerta a puerta). Todas las reservas se entregan en el `delivery_point` del viaje, y los clientes se adaptan a él. Se quitan `trips.direct_min_l`, `trips.direct_fee_cents`, `trips.max_direct_stops`, `bookings.delivery_type`, `bookings.delivery_address` y el ENUM `delivery_type`.

## Diagrama

```mermaid
erDiagram
    LOCATIONS ||--o{ TRIPS : "origen"
    LOCATIONS ||--o{ TRIPS : "destino"
    USERS ||--o{ TRIPS : "publica (transportista)"
    USERS ||--o{ BOOKINGS : "solicita (cliente)"
    USERS |o--o{ USERS : "verifica (admin)"
    TRIPS ||--o{ BOOKINGS : "contiene"

    USERS {
        integer id PK
        varchar_100 name
        varchar_150 company_name "Cond., opcional para admin"
        varchar_150 email UK "en minúsculas"
        varchar_255 password_hash
        user_role role "client | carrier | admin"
        verification_status verification_status "Cond., NULL salvo transportista: pending | verified | rejected"
        integer verified_by FK "NULL, admin que verificó; solo transportistas"
        timestamptz created_at
    }
    LOCATIONS {
        integer id PK
        varchar_5 ine_code UK "código INE de municipio"
        varchar_150 name "nombre oficial INE"
        varchar_100 province
        double_precision latitude
        double_precision longitude
    }
    TRIPS {
        integer id PK
        integer carrier_id FK
        integer origin_id FK
        integer destination_id FK "distinto del origen"
        text pickup_point
        text delivery_point
        timestamptz departure_at
        timestamptz arrival_at "posterior a la salida"
        integer capacity_l "mayor que 0"
        integer capacity_g "mayor que 0"
        integer price_per_m3_cents
        integer min_price_cents
        trip_status status "published | in_transit | completed | cancelled"
        timestamptz created_at
        timestamptz updated_at
    }
    BOOKINGS {
        integer id PK
        integer trip_id FK
        integer client_id FK
        text cargo_description
        integer volume_l "mayor que 0"
        integer weight_g "mayor que 0"
        integer total_price_cents "fijado al solicitar"
        booking_status status "pending | confirmed | rejected | cancelled | in_transit | delivered"
        timestamptz created_at
        timestamptz updated_at
    }
```

Leyenda: PK = clave primaria, FK = clave foránea, UK = único, Cond. = obligatorio solo en algunos casos, NULL = puede quedar vacío. Todo lo demás es obligatorio (NOT NULL). En el diagrama los tipos llevan «_» en lugar de paréntesis o espacios (p. ej. `varchar_100` = VARCHAR(100)).

## Tablas

### USERS · 9 campos

Una cuenta por empresa o profesional. Cada usuario tiene un único rol.

| Campo | Tipo / clave | Oblig. | Descripción y uso |
|---|---|---|---|
| id | INTEGER · PK | Sí | Identificador único generado automáticamente. |
| name | VARCHAR(100) | Sí | Nombre de la persona responsable de la cuenta. |
| company_name | VARCHAR(150) | Cond. | Nombre comercial de la empresa o profesional. Puede omitirse para el administrador. |
| email | VARCHAR(150) · UK | Sí | Correo de acceso único, normalizado a minúsculas. |
| password_hash | VARCHAR(255) | Sí | Hash seguro de la contraseña. Nunca se guarda en texto plano. |
| role | user_role (ENUM) | Sí | Permiso de acceso: `client`, `carrier` o `admin`. |
| verification_status | verification_status (ENUM) | Cond. | Verificación simulada: `pending`, `verified` o `rejected`. NULL si no es transportista. |
| verified_by | INTEGER · FK → users.id | Cond. | **Añadido.** Administrador que verificó al transportista. NULL si no se ha verificado o no es transportista. |
| created_at | TIMESTAMPTZ | Sí | Fecha y hora de alta de la cuenta. Por defecto, NOW(). |

### LOCATIONS · 6 campos

Catálogo de municipios de España, incluidos los pequeños. Se importa una vez y no requiere CRUD de usuario.

| Campo | Tipo / clave | Oblig. | Descripción y uso |
|---|---|---|---|
| id | INTEGER · PK | Sí | Identificador interno del municipio. |
| ine_code | VARCHAR(5) · UK | Sí | Código oficial de municipio (5 dígitos, conserva ceros iniciales). |
| name | VARCHAR(150) | Sí | Nombre oficial del municipio, usado en el autocompletado. |
| province | VARCHAR(100) | Sí | Provincia o ámbito provincial que distingue localidades homónimas. |
| latitude | DOUBLE PRECISION | Sí | Latitud del punto de referencia del municipio, en grados. |
| longitude | DOUBLE PRECISION | Sí | Longitud del punto de referencia del municipio, en grados. |

Búsqueda geográfica: importar el catálogo oficial con código INE y coordenadas. Buscar por nombre y provincia; la proximidad se calcula con Haversine sobre puntos de referencia municipales, no direcciones ni kilómetros por carretera. Los núcleos no municipales se indican en la dirección libre.

### TRIPS · 15 campos

Cada viaje es independiente: el transportista puede publicar otro trayecto con origen y destino invertidos sin crear vínculos entre ambos.

| Campo | Tipo / clave | Oblig. | Descripción y uso |
|---|---|---|---|
| id | INTEGER · PK | Sí | Identificador único del viaje. |
| carrier_id | INTEGER · FK → users.id | Sí | Transportista propietario. |
| origin_id | INTEGER · FK → locations.id | Sí | Municipio de origen. |
| destination_id | INTEGER · FK → locations.id | Sí | Municipio de destino. |
| pickup_point | TEXT | Sí | Dirección acordada para depositar o recoger la mercancía en origen. |
| delivery_point | TEXT | Sí | Punto de entrega del viaje. Todas las reservas se entregan aquí. |
| departure_at | TIMESTAMPTZ | Sí | Fecha y hora previstas de salida. |
| arrival_at | TIMESTAMPTZ | Sí | Fecha y hora estimadas de llegada, posteriores a la salida. |
| capacity_l | INTEGER | Sí | Volumen inicialmente ofrecido en CargoMatch, en litros (1 m³ = 1000 L), no capacidad total del vehículo. |
| capacity_g | INTEGER | Sí | Peso adicional inicialmente ofrecido en CargoMatch, en gramos. |
| price_per_m3_cents | INTEGER | Sí | Tarifa vigente en céntimos de euro por metro cúbico. |
| min_price_cents | INTEGER | Sí | Importe mínimo del envío, en céntimos. |
| status | trip_status (ENUM) | Sí | `published`, `in_transit`, `completed` o `cancelled`. |
| created_at | TIMESTAMPTZ | Sí | Fecha y hora de creación del viaje. |
| updated_at | TIMESTAMPTZ | Sí | Fecha y hora de la última modificación del viaje. |

Entrega: la mercancía se recoge en `pickup_point` y se entrega en `delivery_point`, los dos publicados por el transportista. El precio es el mayor entre volumen × tarifa y el mínimo por envío. Ejemplo: 0,1 m³ = 100 L; 30 €/m³ = 3000 céntimos/m³; ceil(100 × 3000 / 1000) = 300 céntimos (3 €); con mínimo de 10 € (1000 céntimos), el precio es 1000 céntimos (10 €).

### BOOKINGS · 10 campos

Una solicitud pendiente y una reserva confirmada son el mismo registro; solo cambia su estado. No hace falta una tabla intermedia.

| Campo | Tipo / clave | Oblig. | Descripción y uso |
|---|---|---|---|
| id | INTEGER · PK | Sí | Identificador único de la solicitud o reserva. |
| trip_id | INTEGER · FK → trips.id | Sí | Viaje solicitado. |
| client_id | INTEGER · FK → users.id | Sí | Cliente que solicita la reserva. |
| cargo_description | TEXT | Sí | Descripción de la mercancía y sus características relevantes. |
| volume_l | INTEGER | Sí | Volumen total solicitado por el cliente, en litros (1 m³ = 1000 L). |
| weight_g | INTEGER | Sí | Peso total solicitado por el cliente, en gramos. |
| total_price_cents | INTEGER | Sí | Precio final en céntimos de euro fijado al solicitar. No se recalcula al editar tarifas. |
| status | booking_status (ENUM) | Sí | Estado de la solicitud: empieza en `pending`. |
| created_at | TIMESTAMPTZ | Sí | Fecha y hora en que el cliente solicita la reserva. |
| updated_at | TIMESTAMPTZ | Sí | Fecha y hora de la última modificación o cambio de estado. |

Precio y capacidad: el precio se fija al solicitar: el mayor entre volumen × tarifa y el mínimo por envío, redondeado hacia arriba al céntimo (fórmula en «Unidades y redondeo»). Solo las reservas `confirmed` o posteriores (`in_transit`, `delivered`) comprometen capacidad. `pending`, `rejected` y `cancelled` no consumen espacio.

### Vista trip_availability

Vista opcional (consulta guardada, no tabla): capacidad ofrecida menos reservas `confirmed`, `in_transit` y `delivered`. Todas las cantidades son enteras (litros y gramos):

```sql
CREATE VIEW trip_availability AS
SELECT t.id AS trip_id,
       t.capacity_l - COALESCE(SUM(b.volume_l), 0) AS available_l,
       t.capacity_g - COALESCE(SUM(b.weight_g), 0) AS available_g
FROM trips t
LEFT JOIN bookings b
       ON b.trip_id = t.id
      AND b.status IN ('confirmed', 'in_transit', 'delivered')
GROUP BY t.id;
```

## Unidades y redondeo

- **Dinero en céntimos** (INTEGER, sufijo `_cents`): `trips.price_per_m3_cents`, `trips.min_price_cents`, `bookings.total_price_cents`.
- **Pesos en gramos** (INTEGER, sufijo `_g`): `trips.capacity_g`, `bookings.weight_g`.
- **Volúmenes en litros** (INTEGER, sufijo `_l`): `trips.capacity_l`, `bookings.volume_l`. 1 m³ = 1000 L.
- La tarifa se sigue expresando **por m³** (`price_per_m3_cents`), porque es como cotizan los transportistas.
- **Por qué:** JavaScript guarda los números decimales en coma flotante, y operaciones como 0,1 + 0,2 dan 0,30000000000000004. Con enteros, las sumas, restas y comparaciones de dinero, peso y volumen son exactas. La interfaz convierte a €, kg y m³ solo para mostrar (céntimos / 100, gramos / 1000, litros / 1000) y pasa a enteros lo que escribe el usuario.
- **Precio de una reserva**, calculado al solicitar con aritmética entera y redondeado **hacia arriba al céntimo**:

```
base_cents        = ceil(volume_l * price_per_m3_cents / 1000)
                  = (volume_l * price_per_m3_cents + 999) DIV 1000      -- DIV = división entera
total_price_cents = max(min_price_cents, base_cents)
```

  En PostgreSQL: `(volume_l::bigint * price_per_m3_cents + 999) / 1000`. El paso a `bigint` es solo para el cálculo intermedio, para que la multiplicación no desborde INTEGER; las columnas siguen siendo INTEGER. En JavaScript los productos caben de sobra en el entero seguro, y conviene calcular `Math.floor((volume_l * price_per_m3_cents + 999) / 1000)`.
- **Capacidad al confirmar:** la suma de `volume_l` de las reservas comprometidas más la nueva debe ser `<= capacity_l`, y lo mismo con `weight_g` y `capacity_g`.

## Ciclo de vida de una reserva

```mermaid
stateDiagram-v2
    [*] --> pending : el cliente solicita
    pending --> confirmed : el transportista acepta
    confirmed --> in_transit : empieza el viaje
    in_transit --> delivered : entrega
    pending --> rejected : el transportista rechaza / sale el viaje / se cancela el viaje / cambian condiciones esenciales
    confirmed --> rejected : se cancela el viaje
    pending --> cancelled : el cliente cancela
    confirmed --> cancelled : el cliente cancela
    rejected --> [*]
    cancelled --> [*]
    delivered --> [*]
```

| Estado | Significado | Quién lo provoca |
|---|---|---|
| `pending` | Solicitada, a la espera de decisión | El cliente, al solicitar |
| `confirmed` | Aceptada por el transportista | El transportista del viaje |
| `rejected` | Rechazada | El transportista del viaje (directamente, al salir el viaje, al cancelar el viaje o al cambiar condiciones esenciales) |
| `cancelled` | Cancelada | El cliente |
| `in_transit` | En transporte | — |
| `delivered` | Entregada | — |

El estado indica quién actuó: `rejected` = el transportista del viaje; `cancelled` = el cliente. Por eso no hace falta un campo de autor.

## Reglas de las reservas

1. **Solicitar.** Solo se puede solicitar una reserva si el viaje está **publicado** y su **salida es futura**. Una vez salido el viaje no se admiten solicitudes.
2. **Confirmar.** Solo el transportista propietario decide. Al confirmar se comprueba el rol, que el viaje esté **publicado**, que la **salida sea futura** y que la solicitud esté `pending`. Dentro de una transacción se bloquea la fila del viaje (`SELECT ... FOR UPDATE`), se recalculan peso y volumen y solo entonces se pasa a `confirmed`.
3. **Rechazar.** El transportista solo puede **rechazar** solicitudes `pending` (`pending` → `rejected`).
4. **El transportista no puede cancelar una reserva suelta.** Solo puede rechazar solicitudes pendientes o cancelar el viaje entero.
5. **Cancelar (cliente).** El cliente puede cancelar su propia reserva antes de la salida si está `pending` o `confirmed` (→ `cancelled`). Si estaba `confirmed`, su capacidad vuelve a quedar libre (se calcula, no se guarda).
6. **Salida del viaje.** Al iniciar el viaje, todas las reservas que sigan `pending` pasan automáticamente a `rejected`.
7. **Edición con condiciones esenciales.** Si el transportista cambia condiciones esenciales del viaje, las solicitudes `pending` pasan a `rejected`.
8. **Cancelación del viaje.** Si el transportista cancela el viaje, **todas sus reservas pasan a `rejected`**, salvo las que ya estaban `cancelled`, que se quedan como están. Se hace en la misma transacción que la cancelación del viaje. Las reservas ya `rejected` siguen `rejected`.
9. Edición y cancelación usan el mismo bloqueo de fila que la confirmación.

## Integridad y relaciones

| Relación (PK → FK) | Cardinalidad | Significado |
|---|---|---|
| users.id → trips.carrier_id | 1 : 0..N | Un transportista publica muchos viajes. |
| users.id → bookings.client_id | 1 : 0..N | Un cliente solicita muchas reservas. |
| users.id → users.verified_by | 1 : 0..N | Un administrador verifica muchos transportistas. |
| locations.id → trips.origin_id | 1 : 0..N | Un municipio puede ser origen de muchos viajes. |
| locations.id → trips.destination_id | 1 : 0..N | Un municipio puede ser destino de muchos viajes. |
| trips.id → bookings.trip_id | 1 : 0..N | Un viaje admite varias reservas. |

Clientes y viajes: relación N:M mediante `bookings`. Cada reserva tiene un cliente y un viaje; puede haber varias reservas del mismo cliente en un viaje.

**Claves:** PK autogeneradas; `email` e `ine_code` únicos. FK con ON DELETE RESTRICT para preservar referencias. No borrar viajes con reservas; cancelar.

**ENUM:**
- `user_role` = `client`, `carrier`, `admin`
- `verification_status` = `pending`, `verified`, `rejected`
- `trip_status` = `published`, `in_transit`, `completed`, `cancelled`
- `booking_status` = `pending`, `confirmed`, `rejected`, `cancelled`, `in_transit`, `delivered`

**Validaciones (CHECK):** `capacity_l > 0`, `capacity_g > 0`, `price_per_m3_cents > 0`, `volume_l > 0`, `weight_g > 0`, `total_price_cents > 0`; `min_price_cents >= 0`; origen distinto de destino; llegada posterior a salida; coordenadas válidas. Fechas de creación y actualización con NOW() al principio; `updated_at` se actualiza en cada cambio (en `trips` y `bookings`).

**Índices sugeridos:** `trips(origin_id, destination_id, departure_at)`, `bookings(trip_id, status)` y `bookings(client_id)`. Para autocompletado, buscar `name` y `province`; normalizar tildes si procede.

## Reglas de negocio del backend

- **Permisos:** solo un transportista verificado puede publicar; solo un cliente puede solicitar; solo un administrador puede cambiar la verificación simulada (y queda registrado en `verified_by`).
- **Edición:** solo viajes publicados y futuros. No se modifican ruta, fechas o puntos si hay reservas `confirmed`. Si el transportista cambia condiciones esenciales, las solicitudes `pending` pasan a `rejected` (no a `cancelled`, y sin opción de volver a confirmarlas). No se reduce la capacidad por debajo de lo comprometido. No se alteran los precios guardados. Si la tarifa cambia antes de solicitar, se muestra el nuevo precio y se pide confirmación.
- **Disponibilidad:** vista opcional `trip_availability`. Los eventos de Socket.io se emiten después de confirmar la transacción.
