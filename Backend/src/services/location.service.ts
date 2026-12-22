import * as locationRepository from "../repositories/location.repository.ts";
import {
    DEFAULT_LOCATIONS_LIMIT,
    MAX_LOCATIONS_LIMIT
} from "../types/location.types.ts";
import type {
    LocationDTO,
    SearchLocationsFilters,
    SearchLocationsResult
} from "../types/location.types.ts";

/**
 * Busca municipios por texto libre, nombre y/o provincia aplicando límite para autocompletado.
 */
export async function searchLocations(
    input: Partial<SearchLocationsFilters>
): Promise<SearchLocationsResult> {
    const trimmedSearch = input.search?.trim();
    const trimmedName = input.name?.trim();
    const trimmedProvince = input.province?.trim();
    const rawLimit = input.limit ?? DEFAULT_LOCATIONS_LIMIT;
    const limit = Math.min(Math.max(Math.trunc(rawLimit), 1), MAX_LOCATIONS_LIMIT);

    const locations = await locationRepository.searchLocations({
        search: trimmedSearch || undefined,
        name: trimmedName || undefined,
        province: trimmedProvince || undefined,
        limit
    });

    return {
        data: locations,
        count: locations.length
    };
}

/**
 * Obtiene un municipio por su identificador interno.
 */
export async function getLocationById(id: number): Promise<LocationDTO | null> {
    return locationRepository.findLocationById(id);
}
