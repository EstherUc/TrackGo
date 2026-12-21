import type { Request, Response } from "express";
import { matchedData } from "express-validator";
import * as locationService from "../services/location.service.ts";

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
 */
export async function searchLocations(req: Request, res: Response): Promise<void> {
    try {
        const queryData = matchedData<ValidatedSearchQuery>(req, { locations: ["query"] });
        const result = await locationService.searchLocations({
            search: queryData.search,
            name: queryData.name,
            province: queryData.province,
            limit: queryData.limit
        });

        res.status(200).json(result);
    } catch (error) {
        console.error("Error al buscar municipios:", error);
        res.status(500).json({ message: "Error interno del servidor al buscar municipios" });
    }
}

/**
 * GET /locations/:id
 * Devuelve el detalle de un municipio por su ID.
 */
export async function getLocationById(req: Request, res: Response): Promise<void> {
    try {
        const { id } = matchedData<ValidatedLocationParams>(req, { locations: ["params"] });
        const location = await locationService.getLocationById(id);

        if (!location) {
            res.status(404).json({ message: "Municipio no encontrado" });
            return;
        }

        res.status(200).json({ data: location });
    } catch (error) {
        console.error("Error al consultar el municipio:", error);
        res.status(500).json({ message: "Error interno del servidor al consultar el municipio" });
    }
}
