# TrackGo · Reglas de negocio de viajes (Trips)

**Alcance:** MVP · **Actualización:** 26/12/2026

Referencia funcional para Trips y su coordinación con Bookings. Recoge las reglas definidas, no el estado de implementación. Los puntos aún por cerrar se distinguen en el apartado 7.

## 1. Roles y permisos

| Acción | Visitante | Cliente | Transportista sin verificar | Transportista verificado |
|---|:---:|:---:|:---:|:---:|
| Buscar y consultar viajes públicos | Sí | Sí | Sí | Sí |
| Solicitar y gestionar reservas propias | No | Sí | No | No |
| Consultar sus propios viajes | No | No | Sí | Sí |
| Consultar reservas recibidas en sus viajes | No | No | Sí | Sí |
| Publicar viajes | No | No | No | Sí |

- Cada cuenta tiene un único rol. Si un transportista necesita enviar mercancía, utiliza una cuenta de cliente independiente.
- Perder la verificación no impide consultar el historial propio.
- Solo el transportista propietario puede modificar, cancelar, iniciar o finalizar sus viajes, respetando las reglas de cada operación.
- El administrador conserva sus permisos de administración; no realiza operaciones en nombre de clientes o transportistas.
- La identidad y los permisos se comprueban en el backend, nunca a partir de identificadores de usuario enviados por el cliente.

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
| Editar | Viaje propio, publicado y con salida futura. | Según los campos modificados (apartado 4). |
| Cancelar | Viaje propio todavía `published`, incluso después de la salida prevista. | `pending` y `confirmed` → `rejected`. |
| Iniciar | Viaje propio en `published`. | `pending` → `rejected`; `confirmed` → `in_transit`. |
| Finalizar | Viaje propio en `in_transit`, una vez entregadas todas las mercancías. | `in_transit` → `delivered`. |

- No se cancela un viaje que ya esté en tránsito ni se revierten los estados terminales.
- Las reservas rechazadas o canceladas conservan su estado. El transportista puede rechazar solicitudes pendientes, pero no cancelar individualmente una reserva confirmada: puede cancelar el viaje completo.
- El cliente puede cancelar sus propias reservas `pending` o `confirmed` mientras el viaje siga publicado y su salida sea futura; pasan a `cancelled`. Si estaba confirmada, libera capacidad. La excepción de cancelar después de la hora prevista se aplica al viaje completo, no modifica esta regla del cliente.
- Para finalizar, el transportista confirma que ha entregado todas las mercancías; la confirmación individual del cliente queda para una fase futura.

**Datos válidos:** municipios existentes y distintos; puntos de recogida y entrega obligatorios; llegada posterior a salida; volumen y peso positivos; tarifa positiva y precio mínimo no negativo. Fechas con zona horaria, litros, gramos y céntimos enteros. Todos los envíos se entregan en el punto de entrega del viaje (sin entrega a domicilio).

## 4. Edición y capacidad

| Campo o cambio | Regla |
|---|---|
| Origen, destino, fechas y puntos de recogida/entrega | Son condiciones esenciales. Si hay reservas confirmadas, no se permite modificarlas. Si no hay confirmadas, se permite el cambio y se rechazan las pendientes. |
| Aumentar capacidad de peso o volumen | Permitido; mantiene las reservas existentes. |
| Reducir capacidad de peso o volumen | Nunca por debajo de lo comprometido. Las solicitudes pendientes se mantienen; se avisa de las afectadas. |
| `price_per_m3_cents` y `min_price_cents` | Solo editables antes de recibir la primera solicitud de reserva. Desde entonces ambas tarifas quedan bloqueadas, aunque las solicitudes se rechacen o cancelen. |

### Capacidad comprometida

| Estado de reserva | Consume capacidad |
|---|:---:|
| `pending`, `rejected`, `cancelled` | No |
| `confirmed`, `in_transit`, `delivered` | Sí |

**Disponible = capacidad ofrecida − capacidad comprometida.** Se calcula de forma independiente para peso y volumen; no se almacena como capacidad adicional.

Si la capacidad disponible es insuficiente al confirmar una solicitud, esta permanece `pending` y puede volver a valorarse si se libera capacidad (P3-RN13).

**Reducción voluntaria — decisión de Trips:** si alguna solicitud pendiente deja de caber tras reducir la capacidad, se avisa al transportista, pero ninguna se rechaza automáticamente. El transportista puede rechazarla expresamente o mantenerla pendiente por si posteriormente se libera o amplía la capacidad. Al confirmar una reserva se comprueba de nuevo el peso y volumen disponibles. Si se necesita reducir por debajo de lo confirmado, no se permite: el transportista puede cancelar el viaje y publicar otro.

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

**Proximidad:** radio independiente para origen y destino, utilizando coordenadas de municipios. Sin radio se busca el municipio exacto; con radio, resultados del más próximo al más lejano. Si se aplican ambos radios, la propuesta es ordenar por la suma de las dos distancias. La distancia es en línea recta (Haversine), no kilómetros por carretera. La propuesta de búsqueda por proximidad y ordenación combinada se consensuará con Persona 1, responsable de la implementación del buscador público.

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

| Operación de Trips | Funciones internas necesarias de Bookings |
|---|---|
| Editar tarifas | Comprobar si existe alguna solicitud, en cualquier estado. |
| Editar capacidad | Consultar peso y volumen comprometidos; consultar pendientes para avisar de las afectadas (sin rechazarlas automáticamente). |
| Editar condiciones esenciales | Comprobar si existen confirmadas; obtener y rechazar las solicitudes pendientes cuando se permite el cambio. |
| Cancelar | Rechazar pendientes y confirmadas. |
| Iniciar | Rechazar pendientes y pasar confirmadas a `in_transit`. |
| Finalizar | Pasar reservas `in_transit` a `delivered`. |

La incorporación de estas funciones internas está acordada; faltan sus nombres, parámetros y valores de retorno. Las actualizaciones automáticas no deben depender de peticiones HTTP ni de validaciones propias de los endpoints de reservas individuales.

## 7. Puntos pendientes y mejoras futuras

| Tema | Situación |
|---|---|
| Motivos de cancelación y rechazo | Ambas partes ven útil registrar un motivo al cancelar una reserva (especialmente confirmada) o un viaje completo. Falta acordar el cambio en BD, si es obligatorio y los motivos de los rechazos automáticos. |
| Contrato técnico de Bookings | Acordada la transacción compartida; faltan las firmas de los métodos internos. |
| Permisos de gestión de viajes existentes tras perder la verificación | Concretar si se restringe la edición; preservar el historial y coordinar las acciones necesarias para resolver viajes y reservas existentes. |

**Fuera del MVP y/o mejoras futuras:** cuentas con varios roles, pagos reales y política económica de cancelaciones, seguimiento GPS, notificaciones en tiempo real y confirmación individual de entrega. Los cambios de estado y disponibilidad deben funcionar sin WebSockets.

---


