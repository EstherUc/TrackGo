import { body, param, query } from "express-validator";

// ---------------------- VALIDACIÓN DEL LISTADO DE TRANSPORTISTAS -------------------- //

// Validar el filtro opcional por estado de verificación
export const listCarriersValidator = [
    query("verification_status")
        .optional()
        .isString()
        .withMessage("El parámetro 'verification_status' debe ser una cadena de texto")
        .isIn(["pending", "verified", "rejected"])
        .withMessage("El parámetro 'verification_status' debe ser pending, verified o rejected")
];

// ---------------------- VALIDACIÓN DE VERIFICACIÓN DE TRANSPORTISTA -------------------- //

// Validar el identificador del transportista y el nuevo estado de verificación (solo verified o rejected)
export const updateCarrierVerificationValidator = [
    param("id")
        .isInt({ min: 1 })
        .withMessage("El identificador del transportista debe ser un número entero positivo")
        .toInt(),
    body("verification_status")
        .exists({ values: "undefined" })
        .withMessage("El campo 'verification_status' es obligatorio")
        .bail()
        .isString()
        .withMessage("El campo 'verification_status' debe ser una cadena de texto")
        .bail()
        .isIn(["verified", "rejected"])
        .withMessage("El campo 'verification_status' debe ser verified o rejected")
];
