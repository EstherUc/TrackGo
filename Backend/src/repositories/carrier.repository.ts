import type { WhereOptions } from "sequelize";
import { User } from "../models/models.ts";
import type {
    CarrierDTO,
    CarrierVerificationDecision,
    ListCarriersFilters
} from "../types/carrier.types.ts";

// Campos que se devuelven del transportista: nunca se incluye password_hash
const CARRIER_ATTRIBUTES: (keyof CarrierDTO)[] = [
    "id",
    "name",
    "company_name",
    "email",
    "verification_status",
    "verified_by",
    "created_at"
];

/**
 * Lista los usuarios con rol transportista (carrier) junto con su estado de verificación.
 * Si se indica verification_status, devuelve solo los transportistas con ese estado.
 */
export async function findCarriers(filters: ListCarriersFilters): Promise<CarrierDTO[]> {
    // Solo transportistas; el filtro por estado es opcional
    const where: WhereOptions = { role: "carrier" };

    if (filters.verification_status !== undefined) {
        Object.assign(where, { verification_status: filters.verification_status });
    }

    const rows = await User.findAll({
        attributes: CARRIER_ATTRIBUTES,
        where,
        order: [["created_at", "ASC"], ["id", "ASC"]],
        raw: true
    });

    return rows as unknown as CarrierDTO[];
}

/**
 * Busca un usuario con rol transportista (carrier) por su ID.
 * Devuelve null si no existe o si no tiene rol carrier.
 */
export async function findCarrierById(id: number): Promise<CarrierDTO | null> {
    const row = await User.findOne({
        attributes: CARRIER_ATTRIBUTES,
        where: { id, role: "carrier" },
        raw: true
    });

    return (row as unknown as CarrierDTO) ?? null;
}

/**
 * Actualiza el estado de verificación de un transportista y registra el ID del administrador.
 * Devuelve el transportista actualizado sin password_hash, o null si no existe con rol carrier.
 */
export async function updateCarrierVerification(
    id: number,
    verificationStatus: CarrierVerificationDecision,
    adminId: number
): Promise<CarrierDTO | null> {
    const [affectedCount] = await User.update(
        {
            verification_status: verificationStatus,
            verified_by: adminId
        },
        {
            where: { id, role: "carrier" }
        }
    );

    if (affectedCount === 0) {
        return null;
    }

    return await findCarrierById(id);
}
