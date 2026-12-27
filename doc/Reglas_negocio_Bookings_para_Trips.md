# TrackGo · Implementación de Bookings para la integración con Trips

**Alcance:** MVP\
**Módulo responsable:** Bookings\
**Módulo consumidor:** Trips\
**Objetivo:**  especificar exclusivamente las funciones que debe
implementar Bookings para que Trips pueda aplicar las reglas de negocio
de los viajes.

Este documento complementa la documentación funcional de Bookings y
Trips. No vuelve a definir sus reglas generales: recoge únicamente el
contrato de integración que debe ofrecer Bookings.

## 1. Criterios generales

Las funciones descritas serán operaciones internas del servicio de
Bookings:

-   No tendrán endpoints HTTP propios.
-   Trips las invocará directamente desde `trip.service.ts`.
-   Recibirán el identificador del viaje y, cuando corresponda, otros
    datos necesarios.
-   Recibirán una instancia `Transaction` obligatoria, abierta por
    Trips.
-   No abrirán, confirmarán ni revertirán transacciones propias.
-   Todas las consultas y actualizaciones se ejecutarán utilizando la
    transacción recibida.
-   No aplicarán las validaciones de permisos, disponibilidad o fechas
    de los endpoints individuales de reservas. Trips ya habrá validado
    la operación sobre el viaje.
-   No eliminarán reservas: únicamente consultarán datos o actualizarán
    estados.

Trips será responsable de abrir la transacción y bloquear previamente la
fila del viaje mediante `SELECT ... FOR UPDATE`. La creación de reservas
ya bloquea esa misma fila antes de insertar, por lo que la comprobación
de la primera solicitud y la edición de tarifas podrán coordinarse
mediante el mismo bloqueo.

## 2. Funciones internas que debe implementar Bookings

Los nombres indicados son descriptivos y podrán concretarse al definir
las firmas definitivas.

### 2.1 Comprobar si un viaje tiene alguna reserva

**Finalidad en Trips:** impedir que se modifiquen las tarifas después de
recibir la primera solicitud.

**Qué debe hacer Bookings:** - Consultar si existe al menos una reserva
asociada al `trip_id` recibido. - Considerar todos los estados:
`pending`, `confirmed`, `rejected`, `cancelled`, `in_transit` y
`delivered`. - Devolver un booleano (`true` si existe alguna reserva;
`false` en caso contrario). - Ejecutar la consulta dentro de la
transacción recibida.

**La función no decide si se permite editar las tarifas:** devuelve la
información para que Trips aplique la regla.

### 2.2 Obtener la capacidad comprometida de un viaje

**Finalidad en Trips:** comprobar que una reducción de capacidad no deja
la oferta por debajo de lo ya comprometido.

**Qué debe hacer Bookings:** - Consultar las reservas del viaje cuyo
estado sea `confirmed`, `in_transit` o `delivered`. - Sumar por separado
`volume_l` y `weight_g`. - Devolver ambos totales. - Devolver cero en
ambos campos cuando no haya reservas que consuman capacidad. - Ejecutar
la consulta dentro de la transacción recibida.

**Resultado esperado:**

  Campo        Contenido
  ------------ -----------------------------------------
  `volume_l`   Suma del volumen comprometido en litros
  `weight_g`   Suma del peso comprometido en gramos

Bookings no calcula ni almacena la capacidad disponible. Trips la
obtiene restando estos totales de la capacidad ofrecida por el viaje.

### 2.3 Consultar las reservas pendientes de un viaje

**Finalidad en Trips:** identificar qué solicitudes pendientes dejan de
caber al reducir la capacidad.

**Qué debe hacer Bookings:** - Consultar las reservas del viaje cuyo
estado sea `pending`. - Devolver únicamente los datos necesarios para
evaluar cada solicitud: `id`, `volume_l` y `weight_g`. - No cambiar el
estado de ninguna reserva. - Ejecutar la consulta dentro de la
transacción recibida.

Trips comparará esas solicitudes con la nueva capacidad y comunicará al
transportista cuáles quedan afectadas. **Bookings no debe rechazarlas
automáticamente.** El transportista podrá mantenerlas pendientes o
rechazarlas expresamente.

### 2.4 Comprobar si un viaje tiene reservas confirmadas

**Finalidad en Trips:** decidir si se pueden modificar las condiciones
esenciales del viaje.

**Qué debe hacer Bookings:** - Comprobar si existe al menos una reserva
del viaje en estado `confirmed`. - Devolver un booleano. - Ejecutar la
consulta dentro de la transacción recibida.

Trips utilizará el resultado así: - Si existen reservas confirmadas, no
permitirá modificar las condiciones esenciales. - Si no existen, podrá
permitir el cambio y solicitar a Bookings que rechace las reservas
pendientes en la misma transacción.

La comprobación se limita al estado `confirmed`; no debe considerar
`pending`, `rejected`, `cancelled`, `in_transit` o `delivered` como
confirmadas.

### 2.5 Rechazar reservas de un viaje según su estado actual

**Finalidad en Trips:** rechazar reservas como consecuencia de una
modificación de condiciones esenciales o de la cancelación del viaje.

**Qué debe hacer Bookings:** - Recibir el `trip_id` y los estados de
reserva que se deben actualizar. - Cambiar a `rejected` únicamente las
reservas de ese viaje cuyo estado coincida con los estados de origen
indicados. - Devolver un resultado que permita conocer cuántas reservas
se han actualizado, si resulta útil para el servicio consumidor. -
Ejecutar la actualización dentro de la transacción recibida.

**Casos de uso:**

  -----------------------------------------------------------------------
  Operación de Trips      Estados de origen       Nuevo estado
  ----------------------- ----------------------- -----------------------
  Modificar condiciones   `pending`               `rejected`
  esenciales, cuando no                           
  hay confirmadas                                 

  Cancelar el viaje       `pending`, `confirmed`  `rejected`
  -----------------------------------------------------------------------

No debe modificar reservas que ya estén en `rejected`, `cancelled`,
`in_transit` o `delivered`.

Esta función es interna: no debe aplicar las restricciones temporales
del endpoint de rechazo individual.

### 2.6 Actualizar reservas al iniciar un viaje

**Finalidad en Trips:** acompañar la transición del viaje de `published`
a `in_transit`.

**Qué debe hacer Bookings**, dentro de la transacción recibida:

  Estado actual de la reserva   Nuevo estado
  ----------------------------- --------------
  `pending`                     `rejected`
  `confirmed`                   `in_transit`

Las reservas en cualquier otro estado deben permanecer sin cambios.

### 2.7 Actualizar reservas al finalizar un viaje

**Finalidad en Trips:** acompañar la transición del viaje de
`in_transit` a `completed`.

**Qué debe hacer Bookings**, dentro de la transacción recibida:

  Estado actual de la reserva   Nuevo estado
  ----------------------------- --------------
  `in_transit`                  `delivered`

Las reservas en cualquier otro estado deben permanecer sin cambios.

## 3. Tipos necesarios

El archivo `booking.types.ts` ya está creado. Contiene los tipos de
creación y modificación de reservas, roles y tipos iniciales para la
integración.

Para estas funciones internas se utilizarán, según las firmas
definitivas:

-   `BookingCapacity`: objeto con `volume_l` y `weight_g`.
-   `PendingBooking`: objeto con `id`, `volume_l` y `weight_g`.
-   `BookingStatus`: tipo ya exportado por `booking.model.ts`.
-   `Transaction`: tipo de Sequelize.

Los tipos se mantendrán sencillos y se ajustarán si las firmas finales
no necesitan alguno de ellos. No se debe duplicar `BookingStatus` ni
crear tipos innecesarios.

## 4. Resumen de las llamadas que realizará Trips

  -----------------------------------------------------------------------
  Acción iniciada en Trips            Funciones de Bookings que
                                      necesitará
  ----------------------------------- -----------------------------------
  Editar tarifas                      Comprobar si existe alguna reserva.

  Aumentar capacidad                  No necesita modificar reservas.

  Reducir capacidad                   Obtener capacidad comprometida y
                                      consultar reservas pendientes.

  Modificar condiciones esenciales    Comprobar si existen reservas
                                      confirmadas y, si no existen,
                                      rechazar las pendientes.

  Cancelar viaje                      Rechazar reservas `pending` y
                                      `confirmed`.

  Iniciar viaje                       Rechazar `pending` y pasar
                                      `confirmed` a `in_transit`.

  Finalizar viaje                     Pasar `in_transit` a `delivered`.
  -----------------------------------------------------------------------

## 5. Estado de implementación en Bookings

### Ya implementado

-   Modelo `Booking` y sus estados.
-   Creación de reservas con bloqueo del viaje y transacción.
-   Modificación de reservas pendientes.
-   Confirmación con comprobación de volumen y peso disponibles.
-   Cancelación individual por el cliente.
-   Rechazo individual por el transportista.
-   Consultas de reservas y detalle.
-   Cálculo y almacenamiento del precio.
-   Tipos iniciales en `booking.types.ts`.

### Pendiente de implementar para Trips

1.  Comprobar si existe cualquier reserva de un viaje.
2.  Obtener volumen y peso comprometidos.
3.  Consultar las reservas pendientes de un viaje.
4.  Comprobar si existen reservas confirmadas.
5.  Rechazar reservas de un viaje según los estados de origen indicados.
6.  Actualizar reservas al iniciar un viaje.
7.  Actualizar reservas al finalizar un viaje.
8.  Exportar las funciones para que `trip.service.ts` pueda importarlas.
9.  Definir sus firmas definitivas y comprobar que todas utilizan la
    transacción recibida.

## 6. Criterio de aceptación

La integración estará terminada cuando Trips pueda invocar todas las
operaciones anteriores pasando su propia transacción, y las consultas y
cambios de reservas se ejecuten dentro de ella.

Si falla cualquier parte de la operación iniciada por Trips, el rollback
debe deshacer tanto los cambios del viaje como los cambios de sus
reservas. Bookings no debe dejar actualizaciones parciales ni abrir una
transacción independiente.
