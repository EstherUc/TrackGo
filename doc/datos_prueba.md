# TrackGo · Datos de prueba de la base de datos

## 1. Objetivo

Este documento describe los datos de demostración incluidos en el script `03_seed.sql`.

El script permite poblar las tablas `users`, `trips` y `bookings` de la base de datos PostgreSQL de TrackGo para probar el funcionamiento de la aplicación con distintos perfiles, viajes y estados de reserva.

La tabla `locations` no se rellena con este script. Se presupone que ya contiene el catálogo de municipios de España.

## 2. Requisitos previos

Antes de ejecutar el script es necesario:

1. Haber creado la estructura de la base de datos de TrackGo.
2. Haber cargado los municipios en `locations`.
3. Disponer de permisos para habilitar la extensión PostgreSQL `pgcrypto`.

El script utiliza `pgcrypto` para generar hashes bcrypt de las contraseñas de demostración.

## 3. Usuarios (`users`)

Se crean siete cuentas de ejemplo: un administrador, tres transportistas y tres clientes.

| Nombre | Empresa | Correo electrónico | Rol | Estado de verificación |
|---|---|---|---|---|
| Administrador TrackGo | — | `admin@trackgo.demo` | `admin` | No aplica |
| Laura Martín | Transportes Martín | `laura.martin@trackgo.demo` | `carrier` | `verified` |
| Javier Ruiz | Logística Ruiz | `javier.ruiz@trackgo.demo` | `carrier` | `verified` |
| Marta López | Marta López | `marta.lopez@trackgo.demo` | `carrier` | `pending` |
| Carlos Pérez | Comercial Pérez | `carlos.perez@trackgo.demo` | `client` | No aplica |
| Ana García | Talleres García | `ana.garcia@trackgo.demo` | `client` | No aplica |
| David Sánchez | Distribuciones Sánchez | `david.sanchez@trackgo.demo` | `client` | No aplica |

### Credenciales de demostración

Todas las cuentas utilizan la misma contraseña:

`TrackGoDemo2027!`

La contraseña no se almacena en texto plano. El script genera un hash bcrypt mediante `crypt()` y `gen_salt('bf', 12)`.

### Verificación de transportistas

- Laura Martín y Javier Ruiz tienen estado `verified`.
- Marta López tiene estado `pending`.
- El campo `verified_by` de Laura y Javier apunta al usuario administrador de TrackGo.
- Los clientes y el administrador tienen `verification_status` y `verified_by` a `NULL`.

## 4. Viajes (`trips`)

Se crean tres viajes con estado inicial `published`.

| Transportista | Origen | Destino | Salida | Llegada |
|---|---|---|---|---|
| Laura Martín | Bilbao | Madrid | 12/01/2027 08:00 | 12/01/2027 13:30 |
| Javier Ruiz | Vitoria-Gasteiz | Barcelona | 14/01/2027 07:30 | 14/01/2027 14:30 |
| Laura Martín | Donostia-San Sebastián | Zaragoza | 16/01/2027 09:00 | 16/01/2027 13:00 |

Los municipios se identifican en `locations` mediante sus códigos INE:

| Municipio | Código INE |
|---|---:|
| Bilbao | `48020` |
| Madrid | `28079` |
| Barcelona | `08019` |
| Vitoria-Gasteiz | `01059` |
| Donostia-San Sebastián | `20069` |
| Zaragoza | `50297` |

### Detalle de los viajes

| Campo | Bilbao → Madrid | Vitoria-Gasteiz → Barcelona | Donostia → Zaragoza |
|---|---:|---:|---:|
| Capacidad ofrecida (`capacity_l`) | 2.500 L | 4.000 L | 1.800 L |
| Capacidad ofrecida (`capacity_g`) | 1.200.000 g (1.200 kg) | 2.000.000 g (2.000 kg) | 900.000 g (900 kg) |
| Tarifa (`price_per_m3_cents`) | 3.500 céntimos/m³ (35 €/m³) | 3.000 céntimos/m³ (30 €/m³) | 2.800 céntimos/m³ (28 €/m³) |
| Precio mínimo (`min_price_cents`) | 1.500 céntimos (15 €) | 2.000 céntimos (20 €) | 1.200 céntimos (12 €) |
| Estado | `published` | `published` | `published` |

### Puntos de recogida y entrega

**Viaje Bilbao → Madrid**
- Recogida: Polígono Industrial de Bolueta, Bilbao.
- Entrega: Centro logístico de Villaverde, Madrid.

**Viaje Vitoria-Gasteiz → Barcelona**
- Recogida: Centro de transporte de Jundiz, Vitoria-Gasteiz.
- Entrega: Zona Franca, Barcelona.

**Viaje Donostia-San Sebastián → Zaragoza**
- Recogida: Polígono 27, Donostia-San Sebastián.
- Entrega: Plataforma logística PLAZA, Zaragoza.

Las fechas se han establecido en enero de 2027 para que sean futuras respecto a diciembre de 2026.

## 5. Reservas (`bookings`)

Se crean cuatro reservas asociadas a los viajes anteriores.

| Viaje | Cliente | Descripción de la mercancía | Volumen | Peso | Precio | Estado |
|---|---|---|---:|---:|---:|---|
| Bilbao → Madrid | Carlos Pérez | Material informático embalado | 500 L | 180 kg | 17,50 € | `confirmed` |
| Bilbao → Madrid | Ana García | Cajas de material de oficina | 300 L | 90 kg | 15,00 € | `pending` |
| Vitoria-Gasteiz → Barcelona | David Sánchez | Repuestos para maquinaria | 750 L | 320 kg | 22,50 € | `confirmed` |
| Donostia → Zaragoza | Ana García | Mobiliario de exposición | 600 L | 250 kg | 16,80 € | `rejected` |

### Ejemplos de cálculo de precios

El precio se guarda en `total_price_cents` y queda fijado al solicitar la reserva.

La fórmula utilizada en el modelo es:

```text
base_cents = ceil(volume_l * price_per_m3_cents / 1000)

total_price_cents = max(min_price_cents, base_cents)
```

Ejemplos incluidos:

- **Material informático:** 500 L × 35 €/m³ = 17,50 €. Se aplica el precio calculado porque supera el mínimo de 15 €.
- **Material de oficina:** 300 L × 35 €/m³ = 10,50 €. Se aplica el mínimo de 15 €.
- **Repuestos para maquinaria:** 750 L × 30 €/m³ = 22,50 €. Se aplica el precio calculado porque supera el mínimo de 20 €.
- **Mobiliario de exposición:** 600 L × 28 €/m³ = 16,80 €. Se aplica el precio calculado porque supera el mínimo de 12 €.

### Efecto de los estados sobre la capacidad

De acuerdo con el modelo de TrackGo:

- Las reservas `confirmed`, `in_transit` y `delivered` consumen capacidad.
- Las reservas `pending`, `rejected` y `cancelled` no consumen capacidad.

Por tanto, las dos reservas confirmadas del ejemplo comprometen capacidad; la pendiente y la rechazada no.

## 6. Resumen de los datos

| Tabla | Registros de demostración |
|---|---:|
| `users` | 7 |
| `trips` | 3 |
| `bookings` | 4 |
| `locations` | No se modifica |

Distribución de usuarios:

| Rol | Cantidad |
|---|---:|
| `admin` | 1 |
| `carrier` | 3 |
| `client` | 3 |

Distribución de reservas:

| Estado | Cantidad |
|---|---:|
| `confirmed` | 2 |
| `pending` | 1 |
| `rejected` | 1 |

## 7. Ejecución y comportamiento del script

El archivo `trackgo_datos_prueba.sql`:

- Abre una transacción (`BEGIN` / `COMMIT`).
- Habilita `pgcrypto` si todavía no está habilitada.
- Inserta los usuarios de demostración.
- Relaciona los transportistas verificados con el administrador mediante `verified_by`.
- Busca los municipios por su código INE para obtener sus identificadores internos.
- Inserta los tres viajes y las cuatro reservas.
- Comprueba que los datos principales no existan antes de insertar, para evitar duplicados al repetir la ejecución.
- Muestra al final recuentos agrupados de usuarios, viajes y reservas.

Si falta alguno de los municipios requeridos o no se encuentran los usuarios necesarios, el bloque correspondiente genera una excepción.

## 8. Consideraciones

- Estos registros son exclusivamente datos ficticios para desarrollo y pruebas.
- Los nombres de empresas, personas, direcciones y mercancías son ejemplos.
- Las credenciales compartidas no deben utilizarse en producción.
- El script no crea nuevos municipios ni modifica el catálogo `locations`.
- El script inserta directamente dos reservas confirmadas. Por tanto, sirve para poblar la base de datos y probar pantallas y consultas, pero no simula el flujo transaccional de confirmación ni la validación de capacidad que debe implementar el backend.
- Los estados de las reservas se insertan como datos iniciales de prueba; las reglas de transición de estados siguen correspondiendo a la lógica de negocio del backend.
