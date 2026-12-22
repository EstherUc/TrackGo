import { beforeEach, describe, expect, it, vi } from "vitest";
import { Op } from "sequelize";

const mockFindAll = vi.fn();
const mockFindByPk = vi.fn();
const mockEscape = vi.fn((val: string) => `'${val.replace(/'/g, "''")}'`);

vi.mock("../../src/models/models.ts", () => ({
    Location: {
        findAll: mockFindAll,
        findByPk: mockFindByPk,
        sequelize: {
            escape: mockEscape
        }
    }
}));

const {
    escapeLikePattern,
    findLocationById,
    normalizeSearchText,
    searchLocations
} = await import("../../src/repositories/location.repository.ts");

describe("location.repository", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe("normalizeSearchText", () => {
        it("convierte a minúsculas, recorta espacios y elimina tildes/diacríticos", () => {
            expect(normalizeSearchText("  Málaga  ")).toBe("malaga");
            expect(normalizeSearchText("A Coruña")).toBe("a coruna");
            expect(normalizeSearchText("ÁLAVA")).toBe("alava");
            expect(normalizeSearchText("Castellón")).toBe("castellon");
        });
    });

    describe("escapeLikePattern", () => {
        it("escapa comodines %, _ y \\ en búsquedas LIKE", () => {
            expect(escapeLikePattern("100%_test\\x")).toBe("100\\%\\_test\\\\x");
        });
    });

    describe("searchLocations", () => {
        it("construye consulta por nombre con priorización de prefijo", async () => {
            mockFindAll.mockResolvedValueOnce([]);

            await searchLocations({ name: "Málaga", limit: 15 });

            expect(mockFindAll).toHaveBeenCalledTimes(1);
            const callArgs = mockFindAll.mock.calls[0][0];
            expect(callArgs.limit).toBe(15);
            expect(callArgs.raw).toBe(true);
            expect(callArgs.where[Op.and]).toHaveLength(1);
            expect(mockEscape).toHaveBeenCalledWith("malaga%");
            expect(callArgs.order).toHaveLength(3);
        });

        it("construye consulta combinada por nombre y provincia", async () => {
            mockFindAll.mockResolvedValueOnce([]);

            await searchLocations({ name: "Bilbao", province: "Bizkaia", limit: 20 });

            const callArgs = mockFindAll.mock.calls[0][0];
            expect(callArgs.where[Op.and]).toHaveLength(2);
        });

        it("construye consulta con search buscando en nombre OR provincia", async () => {
            mockFindAll.mockResolvedValueOnce([]);

            await searchLocations({ search: "Coruña", limit: 10 });

            const callArgs = mockFindAll.mock.calls[0][0];
            expect(callArgs.where[Op.and]).toHaveLength(1);
            expect(callArgs.where[Op.and][0][Op.or]).toHaveLength(2);
            expect(mockEscape).toHaveBeenCalledWith("coruna%");
        });

        it("no añade cláusula where ni orden de prefijo cuando no hay filtros", async () => {
            mockFindAll.mockResolvedValueOnce([]);

            await searchLocations({ limit: 20 });

            const callArgs = mockFindAll.mock.calls[0][0];
            expect(callArgs.where).toBeUndefined();
            expect(callArgs.order).toEqual([
                ["name", "ASC"],
                ["province", "ASC"]
            ]);
        });
    });

    describe("findLocationById", () => {
        it("devuelve el municipio si existe y null si no existe", async () => {
            const madrid = {
                id: 4215,
                ine_code: "28079",
                name: "Madrid",
                province: "Madrid",
                latitude: 40.416775,
                longitude: -3.70379
            };
            mockFindByPk.mockResolvedValueOnce(madrid).mockResolvedValueOnce(null);

            await expect(findLocationById(4215)).resolves.toEqual(madrid);
            await expect(findLocationById(999999)).resolves.toBeNull();
        });
    });
});
