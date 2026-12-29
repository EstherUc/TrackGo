import { findPublicTrips } from "../repositories/trip-search.repository.ts";
import type { TripSearchFilters } from "../types/trip-search.types.ts";
import { HttpError } from "../utils/HttpError.ts";


// ---------------------- BÚSQUEDA PÚBLICA DE VIAJES -------------------- //

// Buscar viajes publicados y futuros para el buscador público
async function searchTrips(filters: Partial<TripSearchFilters> = {}) {

    // ---------------------- REGLAS DE LOS FILTROS -------------------- //

    // Comprobar que el intervalo de fechas es válido
    if (
        filters.departure_from !== undefined &&
        filters.departure_to !== undefined &&
        filters.departure_from.getTime() > filters.departure_to.getTime()
    ) {
        throw new HttpError(400, "La fecha inicial no puede ser posterior a la fecha final");
    }


    // ---------------------- VALORES PREDETERMINADOS -------------------- //

    const queryFilters: TripSearchFilters = {
        ...filters,
        page: filters.page ?? 1,
        limit: filters.limit ?? 20
    };


    // ---------------------- CONSULTAR VIAJES -------------------- //

    const { rows, count } = await findPublicTrips(queryFilters);


    // ---------------------- RESPUESTA PAGINADA -------------------- //

    return {
        data: rows,
        pagination: {
            page: queryFilters.page,
            limit: queryFilters.limit,
            total: count,
            total_pages: Math.ceil(count / queryFilters.limit)
        }
    };
}


export {
    searchTrips
};
