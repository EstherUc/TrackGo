export const DEFAULT_LOCATIONS_LIMIT = 20;
export const MAX_LOCATIONS_LIMIT = 100;

/**
 * Representación pública de un municipio devuelta por la API.
 */
export interface LocationDTO {
    id: number;
    ine_code: string;
    name: string;
    province: string;
    latitude: number;
    longitude: number;
}

/**
 * Filtros normalizados para buscar municipios.
 */
export interface SearchLocationsFilters {
    search?: string;
    name?: string;
    province?: string;
    limit: number;
}

/**
 * Respuesta estándar del endpoint de búsqueda de municipios.
 */
export interface SearchLocationsResult {
    data: LocationDTO[];
    count: number;
}
