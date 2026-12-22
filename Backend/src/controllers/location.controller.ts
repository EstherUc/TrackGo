import type { Request, Response } from "express";
import { matchedData } from "express-validator";
import * as locationService from "../services/location.service.ts";
import { HttpError } from "../utils/HttpError.ts";

interface ValidatedSearchQuery {
    search?: string;
    name?: string;
    province?: string;
    limit?: number;
}

interface ValidatedLocationParams {
    id: number;
}

/**
 * GET /locations
 * Busca municipios por texto libre (search), nombre (name) y/o provincia (province).
 * Los errores inesperados llegan al errorHandler centralizado (Express 5 propaga los rechazos async).
 */
export async function searchLocations(req: Request, res: Response): Promise<void> {
    const queryData = matchedData<ValidatedSearchQuery>(req, { locations: ["query"] });
    const result = await locationService.searchLocations({
        search: queryData.search,
        name: queryData.name,
        province: queryData.province,
        limit: queryData.limit
    });

    res.status(200).json(result);
}

/**
 * GET /locations/:id
 * Devuelve el detalle de un municipio por su ID.
 */
export async function getLocationById(req: Request, res: Response): Promise<void> {
    const { id } = matchedData<ValidatedLocationParams>(req, { locations: ["params"] });
    const location = await locationService.getLocationById(id);

    if (!location) {
        throw new HttpError(404, "Municipio no encontrado");
    }

    res.status(200).json({ data: location });
}
