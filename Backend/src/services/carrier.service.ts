import * as carrierRepository from "../repositories/carrier.repository.ts";
import type { ListCarriersFilters, ListCarriersResult } from "../types/carrier.types.ts";

/**
 * Lista los transportistas registrados y su estado de verificación,
 * con filtro opcional por estado.
 */
export async function listCarriers(
    filters: ListCarriersFilters = {}
): Promise<ListCarriersResult> {
    const carriers = await carrierRepository.findCarriers({
        verification_status: filters.verification_status
    });

    return {
        data: carriers,
        count: carriers.length
    };
}
