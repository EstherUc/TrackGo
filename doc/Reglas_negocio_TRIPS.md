# TrackGo · Reglas de negocio de viajes (Trips)

**Alcance:** MVP · **Actualización:** 01/01/2027

Referencia funcional para Trips y su coordinación con Bookings. Recoge las reglas definidas y el contrato de integración, sin dar por finalizadas las tareas de desarrollo.

## 1. Roles y permisos

| Acción | Visitante | Cliente | Transportista sin verificar | Transportista verificado |
|---|:---:|:---:|:---:|:---:|
| Buscar y consultar viajes públicos | Sí | Sí | Sí | Sí |
| Solicitar y gestionar reservas propias | No | Sí | No | No |
| Consultar sus propios viajes | No | No | Sí | Sí |
| Consultar reservas recibidas en sus viajes | No | No | Sí | Sí |
| Publicar viajes | No | No | No | Sí |
| Editar viajes propios (según condiciones) | No | No | No | Sí |
| Cancelar viajes propios (según condiciones) | No | No | No | Sí |
| Iniciar viajes propios (según condiciones) | No | No | No | Sí |
| Finalizar viajes propios (según condiciones) | No | No | No | Sí |

- Cada cuenta tiene un único rol. Si un transportista necesita enviar mercancía, utiliza una cuenta de cliente independiente.
- La solicitud de verificación del transportista permanece en `pending` hasta que el administrador la aprueba (`verified`) o la rechaza (`rejected`).
- El acceso al historial propio no exige estar verificado.
- Solo el transportista propietario puede modificar, cancelar, iniciar o finalizar sus viajes, respetando las reglas de cada operación.
- El administrador conserva sus permisos de administración; no realiza operaciones en nombre de clientes o transportistas.
- La identidad y los permisos se comprueban en el backend, nunca a partir de identificadores de usuario enviados por el cliente.

### Autenticación y permisos de las rutas de Trips

| Endpoint | `isAuthenticated` | `authorizeRole("carrier")` | `requireVerification` |
|---|:---:|:---:|:---:|
| `POST /trips` | Sí | Sí | Sí |
| `GET /trips/my-trips` | Sí | Sí | No |
| `PATCH /trips/:id` | Sí | Sí | Sí |
| `POST /trips/:id/cancel` | Sí | Sí | Sí |
| `POST /trips/:id/start` | Sí | Sí | Sí |
| `POST /trips/:id/complete` | Sí | Sí | Sí |

**Flujo:** autenticación → rol → verificación (si procede) → validación de datos → controlador → servicio.

- La autenticación recupera los datos del usuario y los guarda en `req.user`. Los middlewares de rol y verificación reutilizan esos datos.
- Los controladores obtienen el identificador del transportista desde `req.user`; los servicios comprueban la propiedad del viaje y las reglas de negocio.

| Situación | HTTP | Mensaje |
|---|:---:|---|
| Sin autenticación | 401 | No estás autenticado |
| Rol no permitido | 403 | No tienes permisos para acceder a este recurso |
| Cuenta no verificada en una operación que lo exige | 403 | Tu cuenta todavía no está verificada |
| Viaje de otro transportista | 403 | Solo puedes editar tus propios viajes (edición) / Solo puedes gestionar tus propios viajes (cambio de estado) |

## 2. Visibilidad y ciclo de vida

```mermaid
flowchart LR
    P["published · Publicado"] -->|Iniciar| T["in_transit · En tránsito"]
    P -->|Cancelar| C["cancelled · Cancelado"]
    T -->|Finalizar| F["completed · Completado"]
    classDef active fill:#E8F2FC,stroke:#3478B9,color:#193D60
    classDef done fill:#E5F4EB,stroke:#27824C,color:#173B29
    classDef cancelled fill:#FCE8E8,stroke:#B94040,color:#672323
    class P,T active
    class F done
    class C cancelled
```

| Situación del viaje | Buscador público | Mis viajes (propietario) |
|---|:---:|:---:|
| `published` y salida futura | Sí | Sí |
| `published` y hora de salida alcanzada o superada | No | Sí |
| `in_transit`, `completed` o `cancelled` | No | Sí |

**La fecha de salida no cambia automáticamente el estado.** Al alcanzarla, desaparece del buscador público y deja de admitir nuevas solicitudes y confirmaciones. El transportista inicia el viaje expresamente. Si no puede salir, puede cancelarlo mientras siga publicado, incluso después de la hora prevista de salida.

El cliente conserva el historial de sus reservas y puede consultar los datos del viaje asociados a ellas, sin acceder a las reservas ajenas. Los viajes y reservas se conservan en el historial.

## 3. Acciones sobre un viaje

| Acción | Condiciones | Efecto sobre las reservas |
|---|---|---|
| Publicar | Transportista verificado; datos válidos y salida futura. | Ninguno. Estado inicial `published`. |
| Editar | Transportista verificado; viaje propio, publicado y con salida futura. | Según los campos modificados (apartado 4). |
| Cancelar | Transportista verificado; viaje propio todavía `published`, incluso después de la salida prevista; motivo obligatorio. | `pending` y `confirmed` → `rejected`. |
| Iniciar | Transportista verificado; viaje propio en `published`, antes o después de la salida prevista. | `pending` → `rejected`; `confirmed` → `in_transit`. |
| Finalizar | Transportista verificado; viaje propio en `in_transit`, una vez entregadas todas las mercancías, antes o después de la llegada prevista. | `in_transit` → `delivered`. |

- No se cancela un viaje que ya esté en tránsito ni se revierten los estados terminales.
- Las reservas rechazadas o canceladas conservan su estado. El transportista puede rechazar solicitudes pendientes, pero no cancelar individualmente una reserva confirmada: puede cancelar el viaje completo.
- El cliente puede cancelar sus propias reservas `pending` o `confirmed` mientras el viaje siga publicado y su salida sea futura; pasan a `cancelled`. Si estaba confirmada, libera capacidad. La excepción de cancelar después de la hora prevista se aplica al viaje completo, no modifica esta regla del cliente.
- Para finalizar, el transportista confirma que ha entregado todas las mercancías.

**Datos válidos:** municipios existentes y distintos; puntos de recogida y entrega obligatorios; llegada posterior a salida; volumen y peso positivos; tarifa positiva y precio mínimo no negativo. Fechas con zona horaria, litros, gramos y céntimos enteros. Todos los envíos se entregan en el punto de entrega del viaje (sin entrega a domicilio).

### Cancelación de viajes

**Endpoint:** `POST /trips/:id/cancel`

El transportista debe estar autenticado, verificado y ser propietario del viaje. El body requiere el motivo de cancelación:

```json
{
    "cancel_description": "Avería en el vehículo"
}
```

| Campo | Regla |
|---|---|
| `cancel_description` | Texto libre obligatorio al cancelar; no admite valores nulos, otros tipos de dato, texto vacío ni texto formado únicamente por espacios. |
| Normalización | Se eliminan los espacios iniciales y finales antes de guardar el motivo. |
| Persistencia | Se almacena en `trips.cancel_description` (TEXT, admite NULL). Los viajes nuevos tienen valor `null`; los cancelados antes de incorporar el campo pueden conservarlo. |
| Modificación | Solo se asigna al cancelar el viaje; no se puede modificar mediante la edición ordinaria ni mediante una segunda cancelación. |

```mermaid
flowchart LR
    A["Viaje publicado"] --> B["Cancelar con motivo válido"]
    B --> C["Viaje cancelado y motivo guardado"]
    B --> D["Reservas pendientes → rechazadas"]
    B --> E["Reservas confirmadas → rechazadas"]
    B --> F["Reservas rechazadas o canceladas → sin cambios"]

    classDef cancelled fill:#FCE8E8,stroke:#B94040,color:#672323
    classDef unchanged fill:#E5F4EB,stroke:#27824C,color:#173B29

    class C,D,E cancelled
    class F unchanged
```

| Resultado | Código HTTP |
|---|---:|
| Cancelación correcta: `data` con el viaje en `cancelled` y su motivo | 200 |
| Identificador inválido | 400 |
| Motivo ausente, nulo o de tipo incorrecto | 400 |
| Motivo vacío o formado únicamente por espacios | 400 |
| Usuario no autenticado | 401 |
| Rol, verificación o propiedad no permitidos | 403 |
| Viaje inexistente | 404 |
| Viaje en tránsito, completado o ya cancelado | 409 |

- Se permite cancelar viajes publicados con o sin reservas, incluso después de la hora prevista de salida.
- El motivo del transportista pertenece al viaje: no se copia en `bookings.cancel_description` ni se sobrescriben los motivos de cancelación de los clientes.
- Las reservas rechazadas o canceladas previamente no se modifican. Las fechas previstas de salida y llegada se conservan.
- Se bloquea la fila del viaje y se guardan el estado, el motivo y el rechazo de las reservas pendientes y confirmadas dentro de la misma transacción. Si falla alguna operación, se deshacen todos los cambios.
- Si se reciben dos cancelaciones simultáneas, solo una puede completarse. La otra devuelve HTTP 409 y no sobrescribe el motivo guardado.
- Los viajes cancelados y sus motivos se conservan en el historial.

**Frontend:** solicitar el motivo obligatorio y mostrar un aviso de confirmación informando de que las reservas pendientes y confirmadas serán rechazadas. La API ejecuta la cancelación en una única petición.

### Inicio de viajes

**Endpoint:** `POST /trips/:id/start`

No requiere body. Solo puede iniciarlo su transportista propietario, autenticado y verificado, mientras el viaje siga publicado.

```mermaid
flowchart LR
    A["Viaje publicado"] --> B["Iniciar"]
    B --> C["Viaje en tránsito"]
    B --> D["Reservas pendientes → rechazadas"]
    B --> E["Reservas confirmadas → en tránsito"]
    B --> F["Reservas rechazadas o canceladas → sin cambios"]

    classDef active fill:#E8F2FC,stroke:#3478B9,color:#193D60
    classDef rejected fill:#FCE8E8,stroke:#B94040,color:#672323
    classDef unchanged fill:#E5F4EB,stroke:#27824C,color:#173B29

    class C,E active
    class D rejected
    class F unchanged
```

| Resultado | Código HTTP |
|---|---:|
| Inicio correcto: `data` con el viaje en `in_transit` | 200 |
| Identificador inválido | 400 |
| Usuario no autenticado | 401 |
| Rol, verificación o propiedad no permitidos | 403 |
| Viaje inexistente | 404 |
| Viaje en tránsito, completado o cancelado | 409 |

- Se permite iniciar viajes publicados con o sin reservas, antes o después de la hora prevista de salida.
- Las fechas previstas de salida y llegada no se modifican.
- Una vez iniciado, el viaje deja de estar disponible para nuevas solicitudes y confirmaciones.
- Las transiciones del viaje y sus reservas se realizan en la misma transacción; si falla alguna operación, se deshacen todos los cambios.

### Finalización de viajes

**Endpoint:** `POST /trips/:id/complete`

No requiere body. Solo puede finalizarlo su transportista propietario, autenticado y verificado, mientras el viaje esté en tránsito.

```mermaid
flowchart LR
    A["Viaje en tránsito"] --> B["Finalizar"]
    B --> C["Viaje completado"]
    B --> D["Reservas en tránsito → entregadas"]
    B --> E["Reservas rechazadas o canceladas → sin cambios"]

    classDef done fill:#E5F4EB,stroke:#27824C,color:#173B29
    classDef unchanged fill:#F2F4F7,stroke:#687583,color:#35404D

    class C,D done
    class E unchanged
```

| Resultado | Código HTTP |
|---|---:|
| Finalización correcta: `data` con el viaje en `completed` | 200 |
| Identificador inválido | 400 |
| Usuario no autenticado | 401 |
| Rol, verificación o propiedad no permitidos | 403 |
| Viaje inexistente | 404 |
| Viaje publicado, cancelado o ya completado | 409 |

- Se permite finalizar viajes en tránsito con o sin reservas, antes o después de la hora prevista de llegada.
- Al finalizar, el transportista confirma que ha entregado todas las mercancías. Las reservas en tránsito pasan automáticamente a `delivered`; las restantes conservan su estado.
- Las fechas previstas de salida y llegada no se modifican. El estado `completed` es terminal y el viaje se conserva en el historial.
- Se bloquea la fila del viaje y se actualizan el viaje y sus reservas dentro de la misma transacción. Si falla alguna operación, se deshacen todos los cambios. Si hay dos solicitudes de finalización simultáneas, solo una puede completarse; la otra obtiene HTTP 409.

## 4. Edición y capacidad

| Campo o cambio | Regla |
|---|---|
| Municipios de origen y destino | Solo editables antes de recibir la primera solicitud, independientemente de su estado. Después, para cambiar la ruta hay que cancelar el viaje y publicar otro. |
| Fechas y horas de salida/llegada; puntos de recogida y entrega | Condiciones esenciales. Con reservas confirmadas no se permite el cambio. Con solicitudes pendientes requiere confirmación expresa del transportista antes de rechazarlas. Sin pendientes ni confirmadas, permitido. |
| Aumentar capacidad de peso o volumen | Permitido; mantiene las reservas existentes. |
| Reducir capacidad de peso o volumen | Nunca por debajo de lo comprometido. Las solicitudes pendientes se mantienen; se avisa de las afectadas. |
| `price_per_m3_cents` y `min_price_cents` | Solo editables antes de recibir la primera solicitud de reserva. Desde entonces ambas tarifas quedan bloqueadas, aunque las solicitudes se rechacen o cancelen. |
| `cancel_description` | No editable; se asigna únicamente mediante la cancelación del viaje. |

### Confirmación de cambios esenciales

```mermaid
flowchart TD
    A["Modificar fechas, horas o puntos"] --> B{"¿Hay reservas confirmadas?"}
    B -->|Sí| C["409 · Cambio no permitido"]
    B -->|No| D{"¿Hay solicitudes pendientes?"}
    D -->|No| E["Guardar cambios"]
    D -->|Sí| F["409 · Mostrar aviso y solicitudes afectadas"]
    F --> G{"¿El transportista confirma?"}
    G -->|No| H["Sin cambios"]
    G -->|Sí| I["Revalidar bajo bloqueo"]
    I -->|Condiciones válidas| J["Rechazar pendientes y guardar cambios"]
    I -->|Nuevas pendientes o confirmadas| K["Solicitar confirmación de nuevo o impedir el cambio"]
```

**Edición — `PATCH /trips/:id`:**

| Resultado | Respuesta | Efecto |
|---|---|---|
| Edición válida, incluso sin cambios reales | HTTP 200: `data`, `warnings` | Guarda solo cambios reales; las advertencias de capacidad no impiden guardar. |
| Cambio esencial con pendientes sin confirmación suficiente | HTTP 409: `requires_confirmation: true`, `code: PENDING_BOOKINGS_WILL_BE_REJECTED`, `error`, `booking_ids` | No modifica el viaje ni las reservas. |
| Conflicto de estado o restricciones de reservas | HTTP 409: `error` | No modifica el viaje ni las reservas. |

Para confirmar, el frontend debe repetir el mismo PATCH con los campos que desea modificar y `confirm_pending_rejection_ids` (lista de identificadores aceptados en el aviso). No existe un endpoint independiente de confirmación.

El servidor comprueba de nuevo todas las reglas dentro de una nueva transacción. Si hay nuevas solicitudes pendientes no incluidas en la confirmación, devuelve otro aviso; si alguna reserva ha pasado a confirmada, impide el cambio. Las solicitudes que ya no están pendientes no se rechazan. El rechazo y la edición se guardan conjuntamente. No se mantiene ninguna transacción abierta mientras el transportista decide.

### Capacidad comprometida

| Estado de reserva | Consume capacidad |
|---|:---:|
| `pending`, `rejected`, `cancelled` | No |
| `confirmed`, `in_transit`, `delivered` | Sí |

**Disponible = capacidad ofrecida − capacidad comprometida.** Se calcula de forma independiente para peso y volumen; no se almacena como capacidad adicional.

Si la capacidad disponible es insuficiente al confirmar una solicitud, esta permanece `pending` y puede volver a valorarse si se libera capacidad (P3-RN13).

**Reducción voluntaria — decisión de Trips:** si alguna solicitud pendiente no cabe con la capacidad disponible resultante de la reducción, se avisa al transportista, pero ninguna se rechaza automáticamente. El transportista puede rechazarla expresamente o mantenerla pendiente por si posteriormente se libera o amplía la capacidad. Al confirmar una reserva se comprueba de nuevo el peso y volumen disponibles. Si se necesita reducir por debajo de lo confirmado, no se permite: el transportista puede cancelar el viaje y publicar otro.

La respuesta de edición incluye en `warnings` el código `PENDING_BOOKINGS_WITH_INSUFFICIENT_CAPACITY`, un mensaje y los `booking_ids` afectados. Se comprueba cada pendiente por separado, no la suma de todas ellas. Si la misma edición implica rechazar las pendientes por un cambio esencial, este aviso de capacidad no es necesario.

Ejemplo: reducir de 100 a 70 kg con 40 kg comprometidos deja 30 kg disponibles. Una solicitud de 80 kg sigue `pending`; podrá confirmarse si se amplía la oferta y existe capacidad suficiente. Esta regla evita perder solicitudes y es coherente con P3-RN13.

### Precio

Bookings calcula el importe al solicitar y lo recalcula si el cliente modifica una solicitud pendiente, aplicando las mismas tarifas del viaje. Se conserva el precio almacenado en `total_price_cents` al consultar la reserva. El precio es informativo: **no hay cobros, devoluciones ni penalizaciones reales en el MVP**.

## 5. Búsqueda pública y Mis viajes

| | Buscador público | Mis viajes |
|---|---|---|
| Acceso | Cualquiera | Transportista autenticado |
| Visibilidad | Publicados con salida futura | Todos los propios, incluidos los históricos |
| Filtros | Origen, destino, fecha y capacidad disponible de peso/volumen | Estado, origen, destino, intervalo de salida y próximos viajes |
| Proximidad | Sí, en el MVP | No; municipios exactos |
| Ordenación | Cercanía cuando se aplica proximidad | Fecha de salida (desc. por defecto), origen o destino; asc./desc. |
| Paginación | Backend | Backend |

**Proximidad:** radio independiente para origen y destino, utilizando coordenadas de municipios. Sin radio se busca el municipio exacto; con radio, resultados del más próximo al más lejano. Si se aplican ambos radios, la propuesta es ordenar por la suma de las dos distancias. La distancia es en línea recta (Haversine), no kilómetros por carretera. Como desempate en la propuesta, se prioriza la fecha de salida más próxima. La propuesta de búsqueda por proximidad y ordenación combinada se consensuará con Persona 1, responsable de la implementación del buscador público.

**Mis viajes — `GET /trips/my-trips`:**

- Filtros opcionales: `status`, `origin_id`, `destination_id`, `departure_from`, `departure_to`, `upcoming`.
- `upcoming=true`: únicamente publicados con salida futura; incompatible con cualquier otro estado. `upcoming=false`: no limita a futuros.
- `sort_by`: `departure_at`, `origin`, `destination`; `sort_order`: `asc`, `desc`. Desempate por ID descendente.
- Paginación: `page=1`, `limit=20` por defecto; máximo 100 resultados por página. Respuesta `data` y `pagination` (`page`, `limit`, `total`, `total_pages`). Sin coincidencias: HTTP 200 y lista vacía.
- Filtrado, ordenación y paginación en la base de datos. Las relaciones de origen y destino incluyen ID, nombre y provincia.

## 6. Coordinación entre Trips y Bookings

**Acuerdo:** el servicio que inicia la operación abre y finaliza la transacción; las funciones internas del otro módulo reciben esa misma transacción. No se hacen peticiones HTTP entre servicios ni se inicia una segunda transacción independiente.

```mermaid
flowchart TD
    A["Acción en Trips"] --> B["Abrir transacción y bloquear viaje"]
    B --> C["Consultar reservas y validar reglas"]
    C --> D["Actualizar viaje y reservas en la misma transacción"]
    D -->|Éxito| E["COMMIT"]
    B -->|Error| F["ROLLBACK"]
    C -->|Error| F
    D -->|Error| F
    classDef ok fill:#E5F4EB,stroke:#27824C,color:#173B29
    classDef error fill:#FCE8E8,stroke:#B94040,color:#672323
    class E ok
    class F error
```

Las operaciones que afecten a capacidad, tarifas y estados (incluida la creación de la primera solicitud) deben coordinar el mismo bloqueo de fila del viaje (`SELECT ... FOR UPDATE`) y revalidar bajo ese bloqueo. No mantener transacciones abiertas mientras el usuario confirma un aviso.

Las funciones internas de Bookings reciben `tripId` y la transacción obligatoria (`Transaction`). Los nombres de las funciones ya están definidos:

| Operación de Trips | Función de Bookings | Resultado |
|---|---|---|
| Editar municipios o tarifas | `hasBookingsByTripId(tripId, transaction)` | Booleano: existe alguna solicitud en cualquier estado. |
| Editar capacidad | `getCommittedCapacityByTripId(tripId, transaction)` | `BookingCapacity`: volumen y peso comprometidos. |
| Editar capacidad o condiciones esenciales | `getPendingBookingsByTripId(tripId, transaction)` | Lista de `PendingBooking`: identificador, volumen y peso. |
| Editar condiciones esenciales | `hasConfirmedBookingsByTripId(tripId, transaction)` | Booleano: existen confirmadas. |
| Editar condiciones esenciales tras confirmar | `rejectBookingsByTripId(tripId, ["pending"], transaction)` | Número de reservas actualizadas. |
| Cancelar | `rejectBookingsByTripId(tripId, ["pending", "confirmed"], transaction)` | Número de reservas actualizadas. |
| Iniciar | `startTripBookings(tripId, transaction)` | Número de reservas actualizadas. |
| Finalizar | `completeTripBookings(tripId, transaction)` | Número de reservas actualizadas. |

Los métodos de edición, cancelación, inicio y finalización ya están integrados en Trips. Las actualizaciones automáticas no deben aplicar las restricciones temporales de los endpoints de reservas individuales.

La cancelación, el inicio y la finalización comparten la lógica de transición de estado: recuperación y bloqueo del viaje, comprobación de propiedad y estado permitido, actualización de reservas y actualización del viaje. Se conservan las reglas específicas de cada operación y la atomicidad de la transacción.

Documentos complementarios: [Reglas de negocio de Bookings](Reglas_negocio_BOOKINGS.md) y [Contrato de integración de Bookings para Trips](Reglas_negocio_Bookings_para_Trips.md).


---
