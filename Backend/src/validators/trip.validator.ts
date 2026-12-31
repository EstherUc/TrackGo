import { body, query, param } from "express-validator"; // Para seleccionar y validad una propiedad de req.body
import type { ValidationChain } from "express-validator"; // Tipo de TypeScript que representa una cadena de validaciones



// ---------------------- PUBLICACIÓN DE VIAJES -------------------- //

// Valor máximo admitido por las columnas INTEGER de PostgreSQL
const maxPostgresInteger = 2_147_483_647;

// Formato de fecha y hora ISO 8601 con zona horaria
const tripDateTimePattern =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;



// Generar las validaciones de los campos de un viaje
function createTripBodyValidations(): ValidationChain[] {

    return [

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
}


// Validaciones de los datos recibidos para publicar un viaje
const publishTripValidator: ValidationChain[] =
    createTripBodyValidations();


// ---------------------- CONSULTA DE MIS VIAJES -------------------- //

// Validaciones de los parámetros de consulta de los viajes del transportista
const myTripsValidator: ValidationChain[] = [

    // Validar el estado del viaje
    query("status")
        .optional()
        .isString()
        .withMessage("El estado del viaje debe ser un texto")
        .bail()
        .isIn(["published", "in_transit", "completed", "cancelled"])
        .withMessage("El estado del viaje no es válido"),


    // Validar el identificador del municipio de origen
    query("origin_id")
        .optional()
        .isString()
        .withMessage("El identificador del municipio de origen no es válido")
        .bail()
        .isInt({ min: 1, max: maxPostgresInteger })
        .withMessage("El identificador del municipio de origen debe ser un entero positivo válido"),


    // Validar el identificador del municipio de destino
    query("destination_id")
        .optional()
        .isString()
        .withMessage("El identificador del municipio de destino no es válido")
        .bail()
        .isInt({ min: 1, max: maxPostgresInteger })
        .withMessage("El identificador del municipio de destino debe ser un entero positivo válido"),


    // Validar la fecha mínima de salida
    query("departure_from")
        .optional()
        .isString()
        .withMessage("La fecha inicial debe ser un texto")
        .bail()
        .matches(tripDateTimePattern)
        .withMessage("La fecha inicial debe incluir fecha, hora y zona horaria")
        .bail()
        .isISO8601({ strict: true, strictSeparator: true })
        .withMessage("La fecha inicial no es válida"),


    // Validar la fecha máxima de salida
    query("departure_to")
        .optional()
        .isString()
        .withMessage("La fecha final debe ser un texto")
        .bail()
        .matches(tripDateTimePattern)
        .withMessage("La fecha final debe incluir fecha, hora y zona horaria")
        .bail()
        .isISO8601({ strict: true, strictSeparator: true })
        .withMessage("La fecha final no es válida"),


    // Validar el filtro de viajes futuros
    query("upcoming")
        .optional()
        .isString()
        .withMessage("El filtro de viajes futuros no es válido")
        .bail()
        .isIn(["true", "false"])
        .withMessage("El filtro de viajes futuros debe ser true o false"),


    // Validar el número de página
    query("page")
        .optional()
        .isString()
        .withMessage("El número de página no es válido")
        .bail()
        .isInt({ min: 1, max: maxPostgresInteger })
        .withMessage("El número de página debe ser un entero positivo válido"),


    // Validar el número de resultados por página
    query("limit")
        .optional()
        .isString()
        .withMessage("El límite de resultados no es válido")
        .bail()
        .isInt({ min: 1, max: 100 })
        .withMessage("El límite de resultados debe ser un entero entre 1 y 100"),


    // Validar el campo por el que ordenar los viajes
    query("sort_by")
        .optional()
        .isString()
        .withMessage("El campo de ordenación debe ser un texto")
        .bail()
        .isIn(["departure_at", "origin", "destination"])
        .withMessage("Solo se puede ordenar por fecha de salida, origen o destino"),


    // Validar la dirección de ordenación
    query("sort_order")
        .optional()
        .isString()
        .withMessage("La dirección de ordenación debe ser un texto")
        .bail()
        .isIn(["asc", "desc"])
        .withMessage("La dirección de ordenación debe ser asc o desc")

];


// ---------------------- EDICIÓN DE VIAJES -------------------- //

// Campos que el transportista puede editar
const editableTripFields: string[] = [
    "origin_id",
    "destination_id",
    "pickup_point",
    "delivery_point",
    "departure_at",
    "arrival_at",
    "capacity_l",
    "capacity_g",
    "price_per_m3_cents",
    "min_price_cents"
];


// Validar el identificador del viaje recibido en la URL
const tripIdValidator: ValidationChain = param("id")
    .isInt({ min: 1, max: maxPostgresInteger })
    .withMessage("El identificador del viaje debe ser un entero positivo válido");


// Validaciones de los datos recibidos para editar un viaje
const updateTripValidator: ValidationChain[] = [

    // Validar el identificador del viaje
    tripIdValidator,


    // Comprobar que se han enviado campos editables
    body()
        .custom((value: unknown) => {

            // Comprobar que el body es un objeto válido
            if ( value === null || typeof value !== "object" || Array.isArray(value) ) {
                throw new Error( "El cuerpo de la petición debe ser un objeto JSON" );
            }
            
            const fields = Object.keys(value); // Obtener los nombres de los campos recibidos

            // Impedir que se realice una petición sin datos
            if (fields.length === 0) {
                throw new Error( "Debes indicar al menos un campo para modificar" );
            }

            // Comprobar que todos los campos son editables o corresponden a la confirmación del rechazo
            if ( fields.some(field => !editableTripFields.includes(field) && field !== "confirm_pending_rejection_ids") ) {
                throw new Error( "La petición contiene campos que no se pueden modificar" );
            }

            // Comprobar que se ha enviado al menos un campo editable
            if (!fields.some(field => editableTripFields.includes(field))) {
                throw new Error( "Debes indicar al menos un campo para modificar" );
            }

            return true;
        }),

        // Validar los identificadores de las solicitudes cuyo rechazo acepta el transportista
        body("confirm_pending_rejection_ids")
            .optional()
            .isArray({ min: 1 })
            .withMessage(
                "La confirmación debe contener una lista de identificadores de reservas"
            )
            .bail()
            .custom((value: unknown) =>
                Array.isArray(value) &&
                value.every(id =>
                    typeof id === "number" &&
                    Number.isInteger(id) &&
                    id > 0 &&
                    id <= maxPostgresInteger
                ) &&
                new Set(value).size === value.length
            )
            .withMessage("Los identificadores de las reservas deben ser enteros positivos válidos y no estar repetidos" ),


    // Reutilizar las validaciones de publicación convirtiendo todos los campos en opcionales
    ...createTripBodyValidations().map(validation => validation.optional())

];


// ---------------------- CANCELACIÓN DE VIAJES -------------------- //

// Validar los datos recibidos para cancelar un viaje
const cancelTripValidator: ValidationChain[] = [

    // Validar el motivo obligatorio de la cancelación
    body("cancel_description")
        .isString()
        .withMessage("El motivo de la cancelación debe ser un texto")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Debes introducir un motivo de la cancelación")
];



export {
    publishTripValidator,
    myTripsValidator,
    tripIdValidator,
    updateTripValidator,
    cancelTripValidator
};

