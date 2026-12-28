import * as carrierRepository from "../repositories/carrier.repository.ts";
import { HttpError } from "../utils/HttpError.ts";
import type {
    ListCarriersFilters,
    ListCarriersResult,
    UpdateCarrierVerificationInput,
    UpdateCarrierVerificationResult
} from "../types/carrier.types.ts";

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

/**
 * Aprueba o rechaza la verificación de un transportista y registra el administrador responsable.
 * Si el transportista ya se encuentra en el estado solicitado, lo devuelve sin modificar nada.
 */
export async function updateCarrierVerification(
    input: UpdateCarrierVerificationInput
): Promise<UpdateCarrierVerificationResult> {
    const carrier = await carrierRepository.findCarrierById(input.carrierId);

    if (!carrier) {
        throw new HttpError(404, "Transportista no encontrado");
    }

    // Si ya tiene el estado solicitado, no se actualiza ni se sobreescribe verified_by
    if (carrier.verification_status === input.verification_status) {
        return { data: carrier };
    }

    const updatedCarrier = await carrierRepository.updateCarrierVerification(
        input.carrierId,
        input.verification_status,
        input.adminId
    );

    if (!updatedCarrier) {
        throw new HttpError(404, "Transportista no encontrado");
    }

    return { data: updatedCarrier };
}
