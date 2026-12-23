import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import type { Request, Response } from "express";
import type { CookieOptions } from "express";
import { matchedData } from "express-validator";
import { env } from "../config/env.ts";

import type { RegisterDTO, LoginDTO } from "../types/auth.types.ts";
import { findUserByEmail, createUser, findUserByEmailWithPassword } from "../repositories/auth.repository.ts";
import { HttpError } from "../utils/HttpError.ts";

// Opciones de la cookie del token (las mismas al crearla y al borrarla)
const TOKEN_COOKIE_OPTIONS: CookieOptions = {
    httpOnly: true, // el JavaScript del navegador no puede leerla (protege frente a XSS)
    sameSite: "strict", // solo se envía desde nuestra propia web (protege frente a CSRF)
    secure: env.NODE_ENV === "production", // solo por HTTPS en producción (en local no hay HTTPS)
};
const TOKEN_DURATION_MS = 24 * 60 * 60 * 1000; // 24 horas, igual que el token


async function registerUser(
    req: Request<{}, {}, RegisterDTO>,
    res: Response
): Promise<void> {

    // 1. Recuperar únicamente los datos validados
    const data = matchedData(req, {
        locations: ["body"]
    });

    if (
        typeof data.name !== "string" ||
        typeof data.company_name !== "string" ||
        typeof data.email !== "string" ||
        typeof data.password !== "string" ||
        (data.role !== "client" && data.role !== "carrier")
    ) {
        throw new HttpError(400, "Los datos del registro no son válidos");
    }

    const { name, company_name, email, password, role } = data;


    // 3. Comprobar si el email ya existe
    const existingUser = await findUserByEmail(email);

    if (existingUser) {
        throw new HttpError(409, "El email ya está registrado");
    }

    // 4. Encriptar contraseña
    const password_hash = await bcrypt.hash(password, 10);

    // 5. Crear usuario
    const user = await createUser({
        name,
        company_name,
        email,
        password_hash,
        role,
        verification_status: role === "carrier" ? "pending" : null,
        verified_by: null
    });

    // 6. Responder al frontend
    res.status(201).json({
        ok: true,
        message: "Usuario registrado correctamente",
        data: {
            id: user.id,
            name: user.name,
            company_name: user.company_name,
            email: user.email,
            role: user.role,
            verification_status: user.verification_status
        }
    });
}

async function loginUser(
    req: Request<{}, {}, LoginDTO>,
    res: Response
): Promise<void> {

    try {
        const { email, password } = req.body;
        if (
            typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password.trim()
        ) {
            res.status(400).json({
                ok: false,
                message: "El email y la contraseña son obligatorios"
            });
            return;
        }

        const normalizedEmail = email.trim().toLowerCase();
        const user = await findUserByEmailWithPassword(normalizedEmail);
        if (!user || !(await bcrypt.compare(password, user.password_hash))) {
            res.status(401).json({
                ok: false,
                message: "Credenciales incorrectas"
            });
            return;
        }

        // GENERAR PAYLOAD
        const payload = {
            _id: user.id.toString()
        };

        // GENERAR TOKEN
        const token = jwt.sign(payload, env.JWT_SECRET, {
            expiresIn: "24h"
        });

        // GUARDAR TOKEN EN COOKIE
        res.cookie("token", token, {
            ...TOKEN_COOKIE_OPTIONS,
            maxAge: TOKEN_DURATION_MS
        });

        // DEVOLVER RESPUESTA
        res.status(200).json({
            ok: true,
            message: "Inicio de sesión correcto",
            data: {
                id: user.id,
                name: user.name,
                company_name: user.company_name,
                email: user.email,
                role: user.role,
                verification_status: user.verification_status
            }
        });
    } catch (error) {
        console.error("Error al iniciar sesión:", error);

        res.status(500).json({
            ok: false,
            message: "Error interno al iniciar sesión"
        });
        return;
    }

}

export default {
    registerUser,
    loginUser
}