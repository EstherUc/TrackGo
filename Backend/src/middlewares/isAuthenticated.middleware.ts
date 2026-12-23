import jwt, { type JwtPayload } from "jsonwebtoken";
import { env } from "../config/env.ts";
import type { RequestHandler } from "express";

import { HttpError } from "../utils/HttpError.ts";
import { findUserAuthDataById } from "../repositories/auth.repository.ts";

// Lo que hay dentro del token: lo estándar de JWT (exp, iat...) + nuestros datos
interface TokenPayload extends JwtPayload {
    _id: string;
}

// COMPROBAR AUTENTICACIÓN
const isAuthenticated: RequestHandler = async (req, res, next) => {
    // OBTENER TOKEN
    const authHeader = req.headers.authorization;

    const token = req.cookies?.token ||
        (authHeader?.startsWith("Bearer ")
            ? authHeader.split(" ")[1] ?? null
            : null);

    // COMPROBAR QUE EXISTE EL TOKEN
    if (!token) {
        throw new HttpError(401, "No estás autenticado");
    }

    // VERIFICAR TOKEN
    const decoded = jwt.verify(token, env.JWT_SECRET);



    if (
        typeof decoded === "string" ||
        typeof decoded._id !== "string"
    ) {
        throw new HttpError(401, "Token no válido");
    }
    const userId = decoded._id;
    const user = await findUserAuthDataById(userId);

    if (!user) {
        throw new HttpError(401, "Usuario no encontrado");
    }

    // GUARDAR USUARIO EN REQUEST
    req.user = user;
    console.log(req.user);
    

    next();
}

export default isAuthenticated;