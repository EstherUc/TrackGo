# TrackGo · Cálculo del precio de una reserva

## 1. Objetivo

El precio de una reserva se calcula en el momento en que el cliente solicita el transporte. Para ello se tienen en cuenta:

- El volumen de mercancía solicitado por el cliente.
- La tarifa por metro cúbico establecida para el viaje.
- El precio mínimo por envío definido por el transportista.

El importe final se guarda en `bookings.total_price_cents`.

Todos los importes se manejan en céntimos de euro mediante números enteros, evitando cálculos monetarios con decimales.

## 2. Unidades utilizadas

| Campo | Unidad | Descripción |
|---|---|---|
| `volume_l` | Litros | Volumen solicitado por el cliente. |
| `price_per_m3_cents` | Céntimos por m³ | Tarifa del transportista por metro cúbico. |
| `min_price_cents` | Céntimos | Precio mínimo por envío. |
| `total_price_cents` | Céntimos | Precio final calculado y guardado en la reserva. |

Hay que tener en cuenta que **1 metro cúbico equivale a 1.000 litros**.

## 3. Cálculo del precio base

La fórmula utilizada es:

```text
base_cents = ceil(volume_l * price_per_m3_cents / 1000)
```

El resultado se redondea hacia arriba al céntimo. Para realizar este cálculo sin utilizar decimales se emplea aritmética entera:

```sql
base_cents = (volume_l::BIGINT * price_per_m3_cents + 999) / 1000
```

### ¿Qué hace cada parte?

- `volume_l::BIGINT`: convierte el volumen a un entero de 64 bits para que la multiplicación intermedia tenga un rango mayor y se reduzca el riesgo de desbordamiento.
- `* price_per_m3_cents`: multiplica el volumen solicitado por la tarifa por metro cúbico.
- `+ 999`: permite redondear hacia arriba al dividir entre 1.000.
- `/ 1000`: convierte el resultado de litros a metros cúbicos mediante división entera.

La fórmula presupone valores positivos para el volumen y la tarifa.

## 4. Aplicación del precio mínimo

Una vez calculado el precio base, se compara con el precio mínimo del transportista:

```sql
total_price_cents = GREATEST(min_price_cents, base_cents)
```

`GREATEST` devuelve el mayor de los dos valores. Por tanto:

- Si el precio calculado es inferior al mínimo, se aplica el precio mínimo.
- Si el precio calculado es igual o superior al mínimo, se aplica el precio calculado.

De forma equivalente:

```text
total_price_cents = max(min_price_cents, base_cents)
```

## 5. Ejemplo de cálculo

Supongamos que un cliente solicita transportar 500 litros y que el viaje tiene estas condiciones:

| Concepto | Valor |
|---|---:|
| Volumen solicitado | 500 litros |
| Tarifa por metro cúbico | 3.500 céntimos (35 €) |
| Precio mínimo | 1.500 céntimos (15 €) |

### Paso 1. Calcular el precio base

```sql
base_cents = (500 * 3500 + 999) / 1000
base_cents = 1750999 / 1000
base_cents = 1750
```

El precio base es de **1.750 céntimos (17,50 €)**.

### Paso 2. Comparar con el precio mínimo

```sql
total_price_cents = GREATEST(1500, 1750)
total_price_cents = 1750
```

El precio final de la reserva es de **1.750 céntimos (17,50 €)**.

Si el precio mínimo fuese de 2.000 céntimos (20 €), el precio final sería de 2.000 céntimos (20 €), porque el mínimo sería superior al precio base.

## 6. Precio fijado al solicitar la reserva

El resultado se almacena en:

```text
bookings.total_price_cents
```

El precio queda fijado en el momento de crear la solicitud. **No se vuelve a calcular si el transportista modifica posteriormente la tarifa del viaje o su precio mínimo.**

Ejemplo:

1. El transportista publica un viaje con una tarifa de 35 €/m³.
2. El cliente solicita transportar 500 litros.
3. TrackGo calcula el precio y guarda 17,50 € en `bookings.total_price_cents`, suponiendo que el precio mínimo no sea superior.
4. Más adelante, el transportista modifica la tarifa a 40 €/m³.
5. La reserva existente conserva los 17,50 € que se calcularon al solicitarla.

Las nuevas solicitudes sí utilizarán la tarifa y el precio mínimo vigentes en el momento de su creación.

## 7. Ventajas de este criterio

- **Precio estable:** una modificación posterior de las tarifas no altera las reservas existentes.
- **Transparencia:** el importe de la solicitud queda registrado desde su creación.
- **Precisión monetaria:** los importes se almacenan en céntimos, sin depender de operaciones con decimales.
- **Redondeo controlado:** el precio base se redondea siempre hacia arriba al céntimo.
- **Respeto del mínimo:** el transportista recibe al menos el importe mínimo que ha establecido para el envío.

## 8. Resumen de la fórmula

```sql
-- 1. Calcular el precio base en céntimos, redondeando hacia arriba.
base_cents = (volume_l::BIGINT * price_per_m3_cents + 999) / 1000

-- 2. Aplicar el precio mínimo del transportista.
total_price_cents = GREATEST(min_price_cents, base_cents)

-- 3. Guardar el precio final en la reserva.
--    No se recalcula si posteriormente cambia la tarifa del viaje.
```

**Regla de TrackGo:** cada reserva conserva el precio calculado con el volumen solicitado y las condiciones económicas del viaje vigentes en el momento de realizar la solicitud.
