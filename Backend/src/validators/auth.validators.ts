import { body } from "express-validator";

export const registerValidator = [
    body("name")
        .isString()
        .withMessage("El nombre debe ser una cadena de texto")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("El nombre es obligatorio"),

    body("company_name")
        .isString()
        .withMessage("El nombre de la empresa debe ser una cadena de texto")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("El nombre de la empresa es obligatorio"),

    body("email")
        .isString()
        .withMessage("El email debe ser una cadena de texto")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("El email es obligatorio")
        .bail()
        .isEmail()
        .withMessage("El email no es válido")
        .normalizeEmail(),

    body("password")
        .isString()
        .withMessage("La contraseña debe ser una cadena de texto")
        .bail()
        .notEmpty()
        .withMessage("La contraseña es obligatoria"),

    body("role")
        .isIn(["client", "carrier"])
        .withMessage("El rol debe ser client o carrier")
];

export const loginValidator = [
    body("email")
        .isString()
        .withMessage("El email debe ser una cadena de texto")
        .bail()
        .trim()
        .notEmpty()
        .withMessage("El email es obligatorio")
        .bail()
        .isEmail()
        .withMessage("El email no es válido")
        .normalizeEmail(),

    body("password")
        .isString()
        .withMessage("La contraseña debe ser una cadena de texto")
        .bail()
        .notEmpty()
        .withMessage("La contraseña es obligatoria")
];