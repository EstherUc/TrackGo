import { query } from "express-validator";
import type { ValidationChain } from "express-validator";


// Valor máximo admitido por las columnas INTEGER de PostgreSQL
const maxPostgresInteger = 2_147_483_647;

// Formato de fecha y hora ISO 8601 con zona horaria
const tripDateTimePattern =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;


// ---------------------- BÚSQUEDA PÚBLICA DE VIAJES -------------------- //

// Validaciones de los parámetros de consulta de la búsqueda pública de viajes
const tripSearchValidator: ValidationChain[] = [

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


    // Validar el volumen mínimo disponible en litros (P1-05)
    query("min_volume_l")
        .optional()
        .isString()
        .withMessage("El volumen mínimo disponible no es válido")
        .bail()
        .isInt({ min: 1, max: maxPostgresInteger })
        .withMessage("El volumen mínimo disponible debe ser un entero positivo válido"),


    // Validar el peso mínimo disponible en gramos (P1-05)
    query("min_weight_g")
        .optional()
        .isString()
        .withMessage("El peso mínimo disponible no es válido")
        .bail()
        .isInt({ min: 1, max: maxPostgresInteger })
        .withMessage("El peso mínimo disponible debe ser un entero positivo válido")

];


export {
    tripSearchValidator
};
