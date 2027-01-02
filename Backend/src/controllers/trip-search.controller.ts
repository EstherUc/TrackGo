import type { RequestHandler } from "express";

import type { TripSearchFilters, TripSearchQuery } from "../types/trip-search.types.ts";
import { searchTrips } from "../services/trip-search.service.ts";
import { matchedData } from "express-validator";


// ---------------------- BÚSQUEDA PÚBLICA DE VIAJES -------------------- //

// Buscar viajes publicados y futuros (acceso público, sin autenticación)
const searchTripsController: RequestHandler = async (req, res) => {

    const query = matchedData<TripSearchQuery>(req, { locations: ["query"] }); // Recuperar únicamente los parámetros de consulta validados
    const filters: Partial<TripSearchFilters> = {}; // Preparar los filtros que necesita el servicio

    // Incorporar los filtros recibidos y convertir sus tipos
    if (query.origin_id !== undefined) {
        filters.origin_id = Number(query.origin_id);
    }

    if (query.destination_id !== undefined) {
        filters.destination_id = Number(query.destination_id);
    }

    if (query.departure_from !== undefined) {
        filters.departure_from = new Date(query.departure_from);
    }

    if (query.departure_to !== undefined) {
        filters.departure_to = new Date(query.departure_to);
    }

    if (query.min_volume_l !== undefined) {
        filters.min_volume_l = Number(query.min_volume_l);
    }

    if (query.min_weight_g !== undefined) {
        filters.min_weight_g = Number(query.min_weight_g);
    }

    if (query.page !== undefined) {
        filters.page = Number(query.page);
    }

    if (query.limit !== undefined) {
        filters.limit = Number(query.limit);
    }

    const result = await searchTrips(filters);
    res.status(200).json(result);

};


export {
    searchTripsController
};
