import type { Request, Response } from "express";
import bcrypt from "bcrypt";

import type { RegisterDTO } from "../types/auth.types.ts";
import { findUserByEmail, createUser } from "../repositories/auth.repository.ts";

async function registerUser(
    req: Request<{}, {}, RegisterDTO>,
    res: Response
): Promise<void> {
    const { name, company_name, email, password, role } = req.body;

    // 1. Validar campos
    if (
        typeof name !== "string" ||
        typeof company_name !== "string" ||
        typeof email !== "string" ||
        typeof password !== "string" ||
        !name.trim() ||
        !company_name.trim() ||
        !email.trim() ||
        !password.trim() ||
        (role !== "client" && role !== "carrier")
    ) {
        res.status(400).json({
            ok: false,
            message: "Todos los campos son obligatorios"
        });
        return;
    }

    // 2. Normalizar datos
    const normalizedName = name.trim();
    const normalizedCompanyName = company_name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    // 3. Comprobar si el email ya existe
    const existingUser = await findUserByEmail(normalizedEmail);

    if (existingUser) {
        res.status(409).json({
            ok: false,
            message: "El email ya está registrado"
        });
        return;
    }

    // 4. Encriptar contraseña
    const password_hash = await bcrypt.hash(password, 10);

    // 5. Crear usuario
    const user = await createUser({
        name: normalizedName,
        company_name: normalizedCompanyName,
        email: normalizedEmail,
        password_hash,
        role,
        verification_status: role === "carrier" ? "pending" : null,
        verified_by: null
    });

    // 6. Responder al frontend
    res.status(201).json({
        ok: true,
        message: "Usuario registrado correctamente",
        user: {
            id: user.id,
            name: user.name,
            company_name: user.company_name,
            email: user.email,
            role: user.role,
            verification_status: user.verification_status
        }
    });
}

export default { registerUser }