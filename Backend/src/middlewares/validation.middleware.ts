import { validationResult } from "express-validator";
import type { RequestHandler } from "express";

import { HttpError } from "../utils/HttpError.ts";



// ---------------------- VALIDACIÓN DE PETICIONES -------------------- //

// Comprobar los resultados de Express Validator
const validateRequest: RequestHandler = (req, _res, next) => {

    const errors = validationResult(req);  // Recuperar los errores de validación de la petición

    // Si existen errores, delegarlos al middleware de gestión de errores
    if (!errors.isEmpty()) {

        // Obtener únicamente el primer error de cada campo
        const messages = errors.array({ onlyFirstError: true })
            .map(error => typeof error.msg === "string"
                ? error.msg
                : "Hay datos que no son válidos");

        // Crear un error 400 con los mensajes de validación
        next(new HttpError(400, messages.join("; ")));

        return;
    }

    
    next(); // Si no existen errores continua con la petición
};




export {
    validateRequest
};


