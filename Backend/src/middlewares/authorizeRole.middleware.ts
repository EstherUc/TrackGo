import type { Request, Response, NextFunction } from "express";
import type { UserRole } from "../models/user.model.ts";
import { HttpError } from "../utils/HttpError.ts";


/**
 * Comprueba si el usuario tiene alguno de los roles permitidos.
 *
 * @param roles - Roles autorizados para acceder a la ruta
 */
function authorizeRole(...roles: UserRole[]) {
    console.log("soy la funcion exterior");
    
    return (req: Request, _res: Response, next: NextFunction): void => {

        if (!req.user) {
            throw new HttpError(401, "No estás autenticado");
        }

        if (!roles.includes(req.user.role)) {
            throw new HttpError(403, "No tienes permisos para acceder a este recurso");
        }

        next();
    };
}

export default authorizeRole;