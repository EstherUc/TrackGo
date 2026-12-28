import type { RequestHandler } from "express";
import { matchedData } from "express-validator";

import * as carrierService from "../services/carrier.service.ts";
import { HttpError } from "../utils/HttpError.ts";
import type {
    CarrierVerificationDecision,
    ListCarriersFilters
} from "../types/carrier.types.ts";

// ---------------------- PERMISOS DE ADMINISTRACIÓN -------------------- //

// Comprobar que el usuario autenticado tiene rol admin.
// Se hace aquí, dentro del código de administración, sin modificar el middleware de autenticación.
export const requireAdmin: RequestHandler = (req, _res, next) => {

    // Si no hay usuario autenticado, denegar el acceso
    if (!req.user) {
        throw new HttpError(401, "No estás autenticado");
    }

    // Solo el rol admin puede acceder a la administración de transportistas
    if (req.user.role !== "admin") {
        throw new HttpError(403, "Solo los administradores pueden acceder a la administración de transportistas");
    }

    next();
};


// ---------------------- LISTAR TRANSPORTISTAS -------------------- //

// Listar los transportistas y su estado de verificación (solo admin)
export const listCarriersController: RequestHandler = async (req, res) => {

    // Recuperar únicamente los parámetros de consulta validados
    const query = matchedData<ListCarriersFilters>(req, { locations: ["query"] });

    const filters: ListCarriersFilters = {};

    if (query.verification_status !== undefined) {
        filters.verification_status = query.verification_status;
    }

    const result = await carrierService.listCarriers(filters);

    res.status(200).json(result);
};


// ---------------------- VERIFICAR O RECHAZAR TRANSPORTISTA -------------------- //

// Aprobar o rechazar la verificación de un transportista y registrar el admin responsable (solo admin)
export const updateCarrierVerificationController: RequestHandler = async (req, res) => {

    if (!req.user) {
        throw new HttpError(401, "No estás autenticado");
    }

    const params = matchedData<{ id: number }>(req, { locations: ["params"] });
    const body = matchedData<{ verification_status: CarrierVerificationDecision }>(req, { locations: ["body"] });

    const result = await carrierService.updateCarrierVerification({
        carrierId: params.id,
        verification_status: body.verification_status,
        adminId: req.user.id
    });

    res.status(200).json(result);
};
