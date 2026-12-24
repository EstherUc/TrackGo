import { body } from "express-validator"; // Para seleccionar y validad una propiedad de req.body
import type { ValidationChain } from "express-validator"; // Tipo de TypeScript que representa una cadena de validaciones



// ---------------------- PUBLICACIÓN DE VIAJES -------------------- //

// Valor máximo admitido por las columnas INTEGER de PostgreSQL
const maxPostgresInteger = 2_147_483_647;

// Formato de fecha y hora ISO 8601 con zona horaria
const tripDateTimePattern =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;



// Validaciones de los datos recibidos para publicar un viaje
const publishTripValidator: ValidationChain[] = [

    // Validar el identificador del municipio de origen
    body("origin_id")
        .custom((value: unknown) => typeof value === "number") //nuestra propia validación: nos aseguramos que recibimos un número
        .withMessage("El identificador del municipio de origen debe ser un número")
        .bail()   // Detiene las siguientes comprobaciones si ya se ha producido un error
        .isInt({ min: 1, max: maxPostgresInteger })  // Comprueba que el número sea un entero dentro del rango indicado
        .withMessage("El identificador del municipio de origen debe ser un entero positivo válido"),  //Establece el mensaje que se guardará si falla la comprobación anterior


    // Validar el identificador del municipio de destino
    body("destination_id")
        .custom((value: unknown) => typeof value === "number")
        .withMessage("El identificador del municipio de destino debe ser un número")
        .bail()
        .isInt({ min: 1, max: maxPostgresInteger })
        .withMessage("El identificador del municipio de destino debe ser un entero positivo válido"),


    // Validar el punto de recogida de la mercancía
    body("pickup_point")
        .isString()
        .withMessage("El punto de recogida debe ser un texto")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("El punto de recogida es obligatorio"),


    // Validar el punto de entrega de la mercancía
    body("delivery_point")
        .isString()
        .withMessage("El punto de entrega debe ser un texto")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("El punto de entrega es obligatorio"),


    // Validar la capacidad disponible en litros
    body("capacity_l")
        .custom((value: unknown) => typeof value === "number")
        .withMessage("La capacidad en litros debe ser un número")
        .bail()
        .isInt({ min: 1, max: maxPostgresInteger })
        .withMessage("La capacidad en litros debe ser un entero positivo válido"),


    // Validar la capacidad disponible en gramos
    body("capacity_g")
        .custom((value: unknown) => typeof value === "number")
        .withMessage("La capacidad en gramos debe ser un número")
        .bail()
        .isInt({ min: 1, max: maxPostgresInteger })
        .withMessage("La capacidad en gramos debe ser un entero positivo válido"),


    // Validar el precio por metro cúbico expresado en céntimos
    body("price_per_m3_cents")
        .custom((value: unknown) => typeof value === "number")
        .withMessage("El precio por metro cúbico debe ser un número")
        .bail()
        .isInt({ min: 1, max: maxPostgresInteger })
        .withMessage("El precio por metro cúbico debe expresarse en céntimos enteros y ser mayor que 0"),


    // Validar el precio mínimo por reserva expresado en céntimos
    body("min_price_cents")
        .custom((value: unknown) => typeof value === "number")
        .withMessage("El precio mínimo debe ser un número")
        .bail()
        .isInt({ min: 0, max: maxPostgresInteger })
        .withMessage("El precio mínimo debe expresarse en céntimos enteros y no puede ser negativo"),


    // Validar el formato de la fecha y hora de salida
    body("departure_at")
        .isString()  // Comprueba que recibimos una cadena de texto
        .withMessage("La fecha de salida debe ser un texto")
        .bail()
        .matches(tripDateTimePattern)  // Comprueba que cumple la estructura de fecha y hora que hemos definido
        .withMessage("La fecha de salida debe incluir fecha, hora y zona horaria")
        .bail()
        .isISO8601({ strict: true, strictSeparator: true }) // Comprueba que es una fecha válida en formato ISO 8601, strict: true rechaza fechas inexistentes (como el 30 de febrero) y strictSeparator: true exige la T como separación entre fecha y hora
        .withMessage("La fecha de salida no es válida"),


    // Validar el formato de la fecha y hora de llegada
    body("arrival_at")
        .isString()                                                                 
        .withMessage("La fecha de llegada debe ser un texto")
        .bail()
        .matches(tripDateTimePattern)                                               
        .withMessage("La fecha de llegada debe incluir fecha, hora y zona horaria")
        .bail()
        .isISO8601({ strict: true, strictSeparator: true }) 
        .withMessage("La fecha de llegada no es válida"),

];




export {
    publishTripValidator
};

