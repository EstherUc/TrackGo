# TrackGo – Reglas de negocio
## Persona 3: Reservas y capacidad

**Versión:** 1.0  
**Alcance:** MVP  
**Responsable:** Persona 3 – Reservas y capacidad

Este documento recoge las reglas de negocio acordadas para el módulo de reservas y capacidad de TrackGo. Las reglas relacionadas con el ciclo de vida de los viajes se incluyen como dependencias compartidas con la Persona 2.

Las notificaciones mediante Socket.IO, mensajes Toast, icono de campana, contador e historial de notificaciones quedan fuera del MVP y se consideran posibles extras para futuras versiones.

---

## 1. Creación de reservas

### P3-RN01. Solicitud de reserva
- El cliente puede solicitar una reserva para un viaje.
- El viaje debe estar en estado `published`.
- La fecha de salida debe ser futura.
- El volumen y el peso deben ser mayores que cero.
- La descripción de la mercancía es obligatoria.

### P3-RN02. Estado inicial
- Toda reserva nueva se crea con estado `pending`.
- El servidor calcula el precio antes de guardar la reserva.

### P3-RN03. Múltiples reservas
- Un cliente puede crear tantas reservas como quiera para un mismo viaje.
- Puede tener varias reservas `pending` y `confirmed` simultáneamente.
- Cada reserva tiene su propio identificador y se gestiona independientemente.

### P3-RN04. Capacidad en la creación
- No se comprueba la capacidad disponible al crear una reserva.
- La capacidad se comprueba cuando el transportista intenta confirmarla.

### P3-RN05. Plazo de solicitud
- No existe un plazo mínimo de antelación.
- Se puede reservar hasta antes de la salida del viaje, siempre que siga publicado.

---

## 2. Modificación de reservas

### P3-RN06. Modificación de reservas pendientes
- El cliente puede modificar una reserva `pending` tantas veces como quiera.
- Solo puede modificar:
  - Descripción de la mercancía.
  - Volumen.
  - Peso.
- El servidor recalcula automáticamente el precio.
- La reserva mantiene su estado `pending`.

### P3-RN07. Condiciones para modificar
- La reserva debe pertenecer al cliente que solicita la modificación.
- El viaje debe continuar en estado `published`.
- La fecha de salida debe ser futura.
- No se pueden modificar reservas `confirmed`, `rejected`, `cancelled`, `in_transit` o `delivered`.

---

## 3. Cancelación de reservas

### P3-RN08. Cancelación por el cliente
- El cliente puede cancelar directamente sus reservas `pending` y `confirmed`.
- No necesita autorización del transportista.
- No necesita indicar un motivo.

### P3-RN09. Condiciones para cancelar
- La reserva debe pertenecer al cliente que solicita la cancelación.
- El viaje debe estar `published`.
- La fecha de salida debe ser futura.
- No se pueden cancelar reservas `in_transit` o `delivered`.

### P3-RN10. Efectos de la cancelación
- La reserva pasa a `cancelled`.
- Si estaba `confirmed`, libera inmediatamente el volumen y el peso comprometidos.
- La cancelación no afecta a otras reservas del mismo cliente para ese viaje.
- La reserva permanece en el historial.

---

## 4. Confirmación de reservas

### P3-RN11. Confirmación por el transportista
- Solo el transportista propietario del viaje puede confirmar una reserva.
- El viaje debe estar en estado `published`.
- La fecha de salida debe ser futura.
- La reserva debe estar en estado `pending`.
- Debe existir capacidad suficiente en volumen y peso.

### P3-RN12. Confirmación satisfactoria
- La reserva pasa a `confirmed`.
- Comienza a consumir capacidad.
- La operación se realiza dentro de una transacción.

### P3-RN13. Capacidad insuficiente
- Si no existe capacidad suficiente, la reserva permanece `pending`.
- No se modifica ningún dato de la reserva.
- Se informa al transportista de si falta volumen, peso o ambas capacidades.
- El transportista puede volver a intentarlo si se libera capacidad.

### P3-RN14. Concurrencia
- Las confirmaciones se realizan mediante transacciones.
- Se bloquea el registro del viaje mediante `SELECT FOR UPDATE`.
- Se vuelve a calcular la capacidad disponible antes de confirmar.
- Se evita que varias confirmaciones simultáneas superen la capacidad del viaje.

### P3-RN15. Plazo de confirmación
- El transportista puede confirmar reservas mientras el viaje siga `published` y la fecha de salida sea futura.
- No existe un plazo mínimo de antelación.

---

## 5. Rechazo de reservas

### P3-RN16. Rechazo por el transportista
- Solo el transportista propietario del viaje puede rechazar una reserva.
- El viaje debe estar `published`.
- La fecha de salida debe ser futura.
- La reserva debe estar en estado `pending`.
- No es necesario comprobar la capacidad disponible.
- No se requiere indicar un motivo.
- La reserva pasa a `rejected`.
- El cliente puede crear otra reserva para el mismo viaje.

---

## 6. Capacidad de los viajes

### P3-RN17. Consumo de capacidad

| Estado de la reserva | ¿Consume capacidad? |
|---|---|
| `pending` | No |
| `confirmed` | Sí |
| `rejected` | No |
| `cancelled` | No |
| `in_transit` | Sí |
| `delivered` | Sí |

### P3-RN18. Control de capacidad
- Se controlan dos capacidades independientes:
  - Volumen en litros (`capacity_l`).
  - Peso en gramos (`capacity_g`).
- Ambas capacidades deben respetarse.
- Al confirmar una reserva se comprueba la capacidad disponible.
- Al cancelar una reserva confirmada se libera su capacidad.

---

## 7. Precio de las reservas

### P3-RN19. Cálculo del precio
- El precio se calcula exclusivamente en el servidor.
- Se calcula al crear la reserva.
- Se recalcula al modificar una reserva `pending`.
- Se almacena en `total_price_cents`.
- Se utilizan céntimos enteros.
- Se aplica el precio mínimo establecido para el viaje.

Fórmula acordada:

```text
base_cents = ceil(volume_l * price_per_m3_cents / 1000)

total_price_cents = MAX(min_price_cents, base_cents)
```

El cálculo debe implementarse con aritmética entera para evitar errores de precisión de coma flotante.

### P3-RN20. Consulta del precio
- Al consultar una reserva se muestra el precio almacenado.
- No se recalcula durante las consultas.
- El precio es informativo.
- En el MVP no existen pagos ni devoluciones.

---

## 8. Historial y consultas

### P3-RN21. Historial del cliente
- El cliente puede consultar todas sus reservas, independientemente de su estado.
- Se incluyen `pending`, `confirmed`, `rejected`, `cancelled`, `in_transit` y `delivered`.
- Las reservas anteriores permanecen en el historial.

### P3-RN22. Historial del transportista
- El transportista puede consultar todas las reservas asociadas a sus viajes.
- Se incluyen todos los estados.
- Solo puede consultar las reservas de sus propios viajes.

### P3-RN23. Información visible
El cliente podrá consultar:
- Información del viaje.
- Datos del transportista.
- Descripción de la mercancía.
- Volumen y peso.
- Precio calculado.
- Estado de la reserva.
- Fecha de creación.
- Fecha de última modificación.

### P3-RN24. Acceso del administrador
- Puede consultar todas las reservas.
- Tiene acceso al historial completo.
- No puede crear, modificar, confirmar, rechazar ni cancelar reservas.
- No puede intervenir en las operaciones de clientes y transportistas.

### P3-RN25. Conservación de reservas
- Ninguna reserva puede eliminarse físicamente.
- Las reservas canceladas y rechazadas se conservan.
- Cada nueva solicitud genera un registro independiente.
- No se reutilizan identificadores ni registros antiguos.

---

## 9. Transiciones de estado relacionadas con los viajes

Estas reglas son compartidas con la Persona 2, pero afectan directamente al comportamiento de las reservas.

### P3-RN26. Inicio del viaje
Cuando el transportista inicia el viaje:
- Las reservas `pending` pasan a `rejected`.
- Las reservas `confirmed` pasan a `in_transit`.
- Las reservas `rejected` y `cancelled` permanecen sin cambios.

### P3-RN27. Finalización del viaje
Cuando el transportista finaliza el viaje:
- Las reservas `in_transit` pasan a `delivered`.
- Las reservas `rejected` y `cancelled` permanecen sin cambios.

### P3-RN28. Cancelación del viaje
Cuando el transportista cancela un viaje publicado:
- Las reservas `pending` pasan a `rejected`.
- Las reservas `confirmed` pasan a `rejected`.
- Las reservas `rejected` y `cancelled` permanecen sin cambios.

Las operaciones de inicio, finalización y cancelación del viaje, junto con las transiciones de sus reservas, deben ejecutarse mediante transacciones para mantener la coherencia de los datos.

---

## 10. Resumen del alcance

| Área | Reglas |
|---|---|
| Creación de reservas | P3-RN01 a P3-RN05 |
| Modificación | P3-RN06 a P3-RN07 |
| Cancelación | P3-RN08 a P3-RN10 |
| Confirmación | P3-RN11 a P3-RN15 |
| Rechazo | P3-RN16 |
| Capacidad | P3-RN17 a P3-RN18 |
| Precio | P3-RN19 a P3-RN20 |
| Historial y consultas | P3-RN21 a P3-RN25 |
| Ciclo de vida compartido | P3-RN26 a P3-RN28 |

**Total: 28 reglas de negocio.**

### Funcionalidades fuera del MVP
Las siguientes funcionalidades quedan anotadas como extras para futuras versiones:
- Socket.IO y notificaciones en tiempo real.
- Mensajes Toast.
- Icono de campana y contador de notificaciones.
- Almacenamiento e historial persistente de notificaciones.
- Notificaciones por correo electrónico.
