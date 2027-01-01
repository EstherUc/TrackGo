import { body, query, param } from "express-validator"; // Para seleccionar y validad una propiedad de req.body
import type { ValidationChain } from "express-validator"; // Tipo de TypeScript que representa una cadena de validaciones



// ---------------------- PUBLICACIÓN DE VIAJES -------------------- //

// Valor máximo admitido por las columnas INTEGER de PostgreSQL
const maxPostgresInteger = 2_147_483_647;

// Formato de fecha y hora ISO 8601 con zona horaria
const tripDateTimePattern =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;


// ---------------------- VALIDACIONES COMUNES -------------------- //

// Validar un campo numérico entero del body
function validateBodyInteger(field: string, numberMessage: string, integerMessage: string, min = 1): ValidationChain {

    return body(field)
        .custom((value: unknown) => typeof value === "number") //nos aseguramos que recibimos un número (validación propia)
        .withMessage(numberMessage)
        .bail()  // Detiene las siguientes comprobaciones si ya se ha producido un error
        .isInt({ min, max: maxPostgresInteger }) // Comprueba que el número sea un entero dentro del rango indicado
        .withMessage(integerMessage); //Establece el mensaje que se guardará si falla la comprobación anterior
}


// Validar y normalizar un texto obligatorio
function validateRequiredText(field: string, typeMessage: string, emptyMessage: string): ValidationChain {

    return body(field)
        .isString() // Comprueba que recibimos una cadena de texto
        .withMessage(typeMessage)
        .bail()
        .trim()
        .notEmpty()
        .withMessage(emptyMessage);
}


// Validar el formato de una fecha y hora con zona horaria
function validateTripDateTime( validation: ValidationChain, label: string): ValidationChain {

    return validation
        .isString()
        .withMessage(`${label} debe ser un texto`)
        .bail()
        .matches(tripDateTimePattern)   // Comprueba que cumple la estructura de fecha y hora que hemos definido
        .withMessage(`${label} debe incluir fecha, hora y zona horaria`)
        .bail()
        .isISO8601({ strict: true, strictSeparator: true }) // Comprueba que es una fecha válida en formato ISO 8601, strict: true rechaza fechas inexistentes (como el 30 de febrero) y strictSeparator: true exige la T como separación entre fecha y hora
        .withMessage(`${label} no es válida`);
}


// Validar y convertir un parámetro numérico de consulta
function validateQueryInteger( field: string, typeMessage: string, integerMessage: string, max = maxPostgresInteger): ValidationChain {

    return query(field)
        .optional()
        .isString()
        .withMessage(typeMessage)
        .bail()
        .isInt({ min: 1, max })
        .withMessage(integerMessage)
        .bail()
        .toInt();
}


// Validar una opción entre los valores permitidos
function validateQueryOption( field: string, options: string[], typeMessage: string, optionMessage: string): ValidationChain {

    return query(field)
        .optional()
        .isString()
        .withMessage(typeMessage)
        .bail()
        .isIn(options)
        .withMessage(optionMessage);
}


// Validar y convertir una fecha recibida en la query
function validateQueryDateTime( field: string, label: string): ValidationChain {

    return validateTripDateTime(query(field).optional(), label)
        .bail()
        .customSanitizer((value: string) => new Date(value));
}



// ---------------------- PUBLICACIÓN DE VIAJES -------------------- //

// Generar las validaciones de los campos de un viaje
function createTripBodyValidations(): ValidationChain[] {

    return [

        // Municipios
        validateBodyInteger(
            "origin_id",
            "El identificador del municipio de origen debe ser un número",
            "El identificador del municipio de origen debe ser un entero positivo válido"
        ),

        validateBodyInteger(
            "destination_id",
            "El identificador del municipio de destino debe ser un número",
            "El identificador del municipio de destino debe ser un entero positivo válido"
        ),

        // Puntos de recogida y entrega
        validateRequiredText(
            "pickup_point",
            "El punto de recogida debe ser un texto",
            "El punto de recogida es obligatorio"
        ),

        validateRequiredText(
            "delivery_point",
            "El punto de entrega debe ser un texto",
            "El punto de entrega es obligatorio"
        ),

        // Capacidades
        validateBodyInteger(
            "capacity_l",
            "La capacidad en litros debe ser un número",
            "La capacidad en litros debe ser un entero positivo válido"
        ),

        validateBodyInteger(
            "capacity_g",
            "La capacidad en gramos debe ser un número",
            "La capacidad en gramos debe ser un entero positivo válido"
        ),

        // Precios
        validateBodyInteger(
            "price_per_m3_cents",
            "El precio por metro cúbico debe ser un número",
            "El precio por metro cúbico debe expresarse en céntimos enteros y ser mayor que 0"
        ),

        validateBodyInteger(
            "min_price_cents",
            "El precio mínimo debe ser un número",
            "El precio mínimo debe expresarse en céntimos enteros y no puede ser negativo",
            0
        ),

        // Fechas
        validateTripDateTime(body("departure_at"), "La fecha de salida"),

        validateTripDateTime(body("arrival_at"), "La fecha de llegada")
    ];
}


// Validaciones de los datos recibidos para publicar un viaje
const publishTripValidator: ValidationChain[] =
    createTripBodyValidations();


// ---------------------- CONSULTA DE MIS VIAJES -------------------- //

// Validar y preparar los parámetros de consulta
const myTripsValidator: ValidationChain[] = [

    // Estado
    validateQueryOption(
        "status",
        ["published", "in_transit", "completed", "cancelled"],
        "El estado del viaje debe ser un texto",
        "El estado del viaje no es válido"
    ),

    // Municipios
    validateQueryInteger(
        "origin_id",
        "El identificador del municipio de origen no es válido",
        "El identificador del municipio de origen debe ser un entero positivo válido"
    ),

    validateQueryInteger(
        "destination_id",
        "El identificador del municipio de destino no es válido",
        "El identificador del municipio de destino debe ser un entero positivo válido"
    ),

    // Fechas
    validateQueryDateTime("departure_from", "La fecha inicial"),

    validateQueryDateTime("departure_to", "La fecha final"),

    // Viajes futuros
    validateQueryOption(
        "upcoming",
        ["true", "false"],
        "El filtro de viajes futuros no es válido",
        "El filtro de viajes futuros debe ser true o false"
    )
        .bail()
        .customSanitizer((value: string) => value === "true"),

    // Paginación
    validateQueryInteger(
        "page",
        "El número de página no es válido",
        "El número de página debe ser un entero positivo válido"
    ),

    validateQueryInteger(
        "limit",
        "El límite de resultados no es válido",
        "El límite de resultados debe ser un entero entre 1 y 100",
        100
    ),

    // Ordenación
    validateQueryOption(
        "sort_by",
        ["departure_at", "origin", "destination"],
        "El campo de ordenación debe ser un texto",
        "Solo se puede ordenar por fecha de salida, origen o destino"
    ),

    validateQueryOption(
        "sort_order",
        ["asc", "desc"],
        "La dirección de ordenación debe ser un texto",
        "La dirección de ordenación debe ser asc o desc"
    )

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

    validateRequiredText(
        "cancel_description",
        "El motivo de la cancelación debe ser un texto",
        "Debes introducir un motivo de la cancelación"
    )
];



export {
    publishTripValidator,
    myTripsValidator,
    tripIdValidator,
    updateTripValidator,
    cancelTripValidator
};

