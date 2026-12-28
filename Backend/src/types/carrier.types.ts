import type { VerificationStatus } from "../models/user.model.ts";

/**
 * Representación de un transportista devuelta por los endpoints de administración.
 * No incluye password_hash ni otros datos sensibles.
 */
export interface CarrierDTO {
    id: number;
    name: string;
    company_name: string | null;
    email: string;
    verification_status: VerificationStatus | null;
    verified_by: number | null;
    created_at: Date;
}

/**
 * Filtros normalizados para listar transportistas.
 */
export interface ListCarriersFilters {
    verification_status?: VerificationStatus;
}

/**
 * Respuesta estándar del endpoint de listado de transportistas.
 */
export interface ListCarriersResult {
    data: CarrierDTO[];
    count: number;
}

/**
 * Estados finales que un administrador puede asignar al verificar o rechazar un transportista.
 */
export type CarrierVerificationDecision = "verified" | "rejected";

/**
 * Datos de entrada normalizados para actualizar la verificación de un transportista.
 */
export interface UpdateCarrierVerificationInput {
    carrierId: number;
    verification_status: CarrierVerificationDecision;
    adminId: number;
}

/**
 * Respuesta estándar del endpoint de verificación de transportista.
 */
export interface UpdateCarrierVerificationResult {
    data: CarrierDTO;
}
