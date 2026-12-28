import { beforeEach, describe, expect, it, vi } from "vitest";

const mockFindAll = vi.fn();
const mockFindOne = vi.fn();
const mockUpdate = vi.fn();

// Simular el modelo User para no depender de la base de datos
vi.mock("../../src/models/models.ts", () => ({
    User: {
        findAll: mockFindAll,
        findOne: mockFindOne,
        update: mockUpdate
    }
}));

const {
    findCarriers,
    findCarrierById,
    updateCarrierVerification
} = await import("../../src/repositories/carrier.repository.ts");

describe("carrier.repository", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe("findCarriers", () => {
        it("busca solo usuarios con rol carrier", async () => {
            mockFindAll.mockResolvedValueOnce([]);

            await findCarriers({});

            const callArgs = mockFindAll.mock.calls[0][0];
            expect(callArgs.where).toEqual({ role: "carrier" });
        });

        it("añade el filtro por estado de verificación cuando se indica", async () => {
            mockFindAll.mockResolvedValueOnce([]);

            await findCarriers({ verification_status: "pending" });

            const callArgs = mockFindAll.mock.calls[0][0];
            expect(callArgs.where).toEqual({
                role: "carrier",
                verification_status: "pending"
            });
        });

        it("pide solo los campos del listado y nunca password_hash", async () => {
            mockFindAll.mockResolvedValueOnce([]);

            await findCarriers({});

            const callArgs = mockFindAll.mock.calls[0][0];
            expect(callArgs.attributes).toEqual([
                "id",
                "name",
                "company_name",
                "email",
                "verification_status",
                "verified_by",
                "created_at"
            ]);
            expect(callArgs.attributes).not.toContain("password_hash");
        });

        it("devuelve los transportistas encontrados", async () => {
            const laura = {
                id: 2,
                name: "Laura Martín",
                company_name: "Transportes Martín",
                email: "laura.martin@trackgo.demo",
                verification_status: "verified",
                verified_by: 1,
                created_at: new Date("2026-12-01T10:00:00.000Z")
            };
            mockFindAll.mockResolvedValueOnce([laura]);

            await expect(findCarriers({})).resolves.toEqual([laura]);
        });
    });

    describe("findCarrierById", () => {
        it("busca por id y rol carrier sin incluir password_hash", async () => {
            const marta = {
                id: 4,
                name: "Marta López",
                company_name: "Marta López",
                email: "marta.lopez@trackgo.demo",
                verification_status: "pending",
                verified_by: null,
                created_at: new Date("2026-12-02T10:00:00.000Z")
            };
            mockFindOne.mockResolvedValueOnce(marta);

            const result = await findCarrierById(4);

            expect(result).toEqual(marta);
            const callArgs = mockFindOne.mock.calls[0][0];
            expect(callArgs.where).toEqual({ id: 4, role: "carrier" });
            expect(callArgs.attributes).not.toContain("password_hash");
        });

        it("devuelve null si no existe o no es transportista", async () => {
            mockFindOne.mockResolvedValueOnce(null);

            await expect(findCarrierById(999)).resolves.toBeNull();
        });
    });

    describe("updateCarrierVerification", () => {
        it("actualiza verification_status y verified_by solo para rol carrier y devuelve el transportista actualizado", async () => {
            const updated = {
                id: 4,
                name: "Marta López",
                company_name: "Marta López",
                email: "marta.lopez@trackgo.demo",
                verification_status: "verified",
                verified_by: 1,
                created_at: new Date("2026-12-02T10:00:00.000Z")
            };
            mockUpdate.mockResolvedValueOnce([1]);
            mockFindOne.mockResolvedValueOnce(updated);

            const result = await updateCarrierVerification(4, "verified", 1);

            expect(result).toEqual(updated);
            expect(mockUpdate).toHaveBeenCalledWith(
                { verification_status: "verified", verified_by: 1 },
                { where: { id: 4, role: "carrier" } }
            );
            expect(mockFindOne).toHaveBeenCalledTimes(1);
            expect(mockFindOne.mock.calls[0][0].attributes).not.toContain("password_hash");
        });

        it("devuelve null si ninguna fila fue actualizada", async () => {
            mockUpdate.mockResolvedValueOnce([0]);

            const result = await updateCarrierVerification(999, "rejected", 1);

            expect(result).toBeNull();
            expect(mockFindOne).not.toHaveBeenCalled();
        });
    });
});
