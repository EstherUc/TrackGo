import type { NextFunction, Request, Response } from "express";
import { param, query, validationResult } from "express-validator";
import { MAX_LOCATIONS_LIMIT } from "../types/location.types.ts";

export const searchLocationsValidator = [
    query("search")
        .optional()
        .isString()
        .withMessage("El parámetro 'search' debe ser una cadena de texto")
        .trim()
        .notEmpty()
        .withMessage("El parámetro 'search' no puede estar vacío")
        .isLength({ max: 150 })
        .withMessage("El parámetro 'search' no puede superar los 150 caracteres"),
    query("name")
        .optional()
        .isString()
        .withMessage("El parámetro 'name' debe ser una cadena de texto")
        .trim()
        .notEmpty()
        .withMessage("El parámetro 'name' no puede estar vacío")
        .isLength({ max: 150 })
        .withMessage("El parámetro 'name' no puede superar los 150 caracteres"),
    query("province")
        .optional()
        .isString()
        .withMessage("El parámetro 'province' debe ser una cadena de texto")
        .trim()
        .notEmpty()
        .withMessage("El parámetro 'province' no puede estar vacío")
        .isLength({ max: 100 })
        .withMessage("El parámetro 'province' no puede superar los 100 caracteres"),
    query("limit")
        .optional()
        .isInt({ min: 1, max: MAX_LOCATIONS_LIMIT })
        .withMessage(
            `El parámetro 'limit' debe ser un número entero entre 1 y ${MAX_LOCATIONS_LIMIT}`
        )
        .toInt()
];

export const locationIdValidator = [
    param("id")
        .isInt({ min: 1 })
        .withMessage("El identificador del municipio debe ser un número entero positivo")
        .toInt()
];

/**
 * Middleware que devuelve 400 con el detalle de los errores de validación si los hay.
 */
export function handleValidationErrors(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    const result = validationResult(req);
    if (!result.isEmpty()) {
        res.status(400).json({
            message: "Parámetros de búsqueda inválidos",
            errors: result.array().map((error) => ({
                field: error.type === "field" ? error.path : "unknown",
                message: String(error.msg)
            }))
        });
        return;
    }

    next();
}
