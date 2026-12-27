import { query } from "express-validator";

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
