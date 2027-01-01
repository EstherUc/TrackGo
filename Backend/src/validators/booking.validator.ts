import { body, param } from "express-validator";
import type { ValidationChain } from "express-validator";


// Valor máximo admitido por las columnas INTEGER de PostgreSQL
const maxPostgresInteger = 2_147_483_647;


// ---------------------- IDENTIFICADOR DE RESERVA -------------------- //

// Validar el identificador de la reserva recibido por URL
const bookingIdValidator: ValidationChain[] = [

    param("id")
        .isInt({ min: 1, max: maxPostgresInteger })
        .withMessage("El identificador de la reserva debe ser un entero positivo válido")

];


// ---------------------- CREAR RESERVA -------------------- //

// Validaciones de los datos recibidos para crear una reserva
const createBookingValidator: ValidationChain[] = [

    // Validar el identificador del viaje
    body("trip_id")
        .custom((value: unknown) => typeof value === "number")
        .withMessage("El identificador del viaje debe ser un número")
        .bail()
        .isInt({ min: 1, max: maxPostgresInteger })
        .withMessage("El identificador del viaje debe ser un entero positivo válido"),


    // Validar la descripción de la mercancía
    body("cargo_description")
        .isString()
        .withMessage("La descripción de la mercancía debe ser un texto")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Debes introducir una descripción"),


    // Validar el volumen de la mercancía en litros
    body("volume_l")
        .custom((value: unknown) => typeof value === "number")
        .withMessage("El volumen debe ser un número")
        .bail()
        .isInt({ min: 1, max: maxPostgresInteger })
        .withMessage("El volumen debe ser un entero positivo válido"),


    // Validar el peso de la mercancía en gramos
    body("weight_g")
        .custom((value: unknown) => typeof value === "number")
        .withMessage("El peso debe ser un número")
        .bail()
        .isInt({ min: 1, max: maxPostgresInteger })
        .withMessage("El peso debe ser un entero positivo válido")

];


// ---------------------- MODIFICAR RESERVA -------------------- //

// Validaciones de los datos recibidos para modificar una reserva
const updateBookingValidator: ValidationChain[] = [

    // Validar la descripción de la mercancía
    body("cargo_description")
        .isString()
        .withMessage("La descripción de la mercancía debe ser un texto")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Debes introducir una descripción"),


    // Validar el volumen de la mercancía en litros
    body("volume_l")
        .custom((value: unknown) => typeof value === "number")
        .withMessage("El volumen debe ser un número")
        .bail()
        .isInt({ min: 1, max: maxPostgresInteger })
        .withMessage("El volumen debe ser un entero positivo válido"),


    // Validar el peso de la mercancía en gramos
    body("weight_g")
        .custom((value: unknown) => typeof value === "number")
        .withMessage("El peso debe ser un número")
        .bail()
        .isInt({ min: 1, max: maxPostgresInteger })
        .withMessage("El peso debe ser un entero positivo válido")

];

// ---------------------- CANCELAR RESERVA -------------------- //

// Validaciones de los datos recibidos para cancelar una reserva
const cancelBookingValidator: ValidationChain[] = [

    // Validar el motivo de la cancelación
    body("cancel_description")
        .isString()
        .withMessage("El motivo de la cancelación debe ser un texto")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("Debes introducir un motivo de la cancelación")
];


// Exportar validadores
export {
    bookingIdValidator,
    createBookingValidator,
    updateBookingValidator,
    cancelBookingValidator
};