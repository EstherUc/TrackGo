import { beforeEach, describe, expect, it, vi } from "vitest";

const mockFindAll = vi.fn();

// Simular el modelo User para no depender de la base de datos
vi.mock("../../src/models/models.ts", () => ({
    User: {
        findAll: mockFindAll
    }
}));

const { findCarriers } = await import("../../src/repositories/carrier.repository.ts");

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
});
