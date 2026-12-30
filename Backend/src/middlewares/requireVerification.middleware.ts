import type { RequestHandler } from "express";
import { HttpError } from "../utils/HttpError.ts";

const requireVerification: RequestHandler = (req, _res, next): void => {
    if (!req.user) {
        throw new HttpError(401, "No estás autenticado");
    }

    if (req.user.verification_status !== "verified") {
        throw new HttpError(403, "Tu cuenta todavía no está verificada");
    }

    next();
}

export default requireVerification;