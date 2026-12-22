import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LocationDTO } from "../src/types/location.types.ts";

const mockSearchLocations = vi.fn();
const mockFindLocationById = vi.fn();

vi.mock("../src/repositories/location.repository.ts", () => ({
    searchLocations: mockSearchLocations,
    findLocationById: mockFindLocationById
}));

const { default: router } = await import("../src/routes/router.ts");

const app = express();
app.use(express.json());
app.use("/", router);

const MADRID: LocationDTO = {
    id: 4215,
    ine_code: "28079",
    name: "Madrid",
    province: "Madrid",
    latitude: 40.416775,
    longitude: -3.70379
};

const BILBAO: LocationDTO = {
    id: 1120,
    ine_code: "48020",
    name: "Bilbao",
    province: "Bizkaia",
    latitude: 43.263013,
    longitude: -2.934985
};

const CORUNA: LocationDTO = {
    id: 3,
    ine_code: "15030",
    name: "A Coruña",
    province: "A Coruña",
    latitude: 43.3461,
    longitude: -8.4222
};

describe("API de municipios (P1-01)", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe("GET /locations", () => {
        it("busca por nombre y devuelve IDs y campos del municipio", async () => {
            mockSearchLocations.mockResolvedValueOnce([MADRID]);

            const res = await request(app).get("/locations").query({ name: "Madrid" });

            expect(res.status).toBe(200);
            expect(res.body).toEqual({
                data: [MADRID],
                count: 1
            });
            expect(mockSearchLocations).toHaveBeenCalledWith({
                search: undefined,
                name: "Madrid",
                province: undefined,
                limit: 20
            });
        });

        it("busca por texto libre con el parámetro search", async () => {
            mockSearchLocations.mockResolvedValueOnce([CORUNA]);

            const res = await request(app).get("/locations").query({ search: "coruna" });

            expect(res.status).toBe(200);
            expect(res.body.data).toEqual([CORUNA]);
            expect(res.body.count).toBe(1);
            expect(mockSearchLocations).toHaveBeenCalledWith({
                search: "coruna",
                name: undefined,
                province: undefined,
                limit: 20
            });
        });

        it("busca por provincia", async () => {
            mockSearchLocations.mockResolvedValueOnce([BILBAO]);

            const res = await request(app).get("/locations").query({ province: "Bizkaia" });

            expect(res.status).toBe(200);
            expect(res.body).toEqual({
                data: [BILBAO],
                count: 1
            });
            expect(mockSearchLocations).toHaveBeenCalledWith({
                search: undefined,
                name: undefined,
                province: "Bizkaia",
                limit: 20
            });
        });

        it("busca de forma combinada por nombre y provincia con límite personalizado", async () => {
            mockSearchLocations.mockResolvedValueOnce([BILBAO]);

            const res = await request(app)
                .get("/locations")
                .query({ name: "  Bilbao  ", province: "  Bizkaia  ", limit: "5" });

            expect(res.status).toBe(200);
            expect(res.body.data[0].id).toBe(1120);
            expect(mockSearchLocations).toHaveBeenCalledWith({
                search: undefined,
                name: "Bilbao",
                province: "Bizkaia",
                limit: 5
            });
        });

        it("devuelve lista vacía y count 0 cuando no hay resultados", async () => {
            mockSearchLocations.mockResolvedValueOnce([]);

            const res = await request(app)
                .get("/locations")
                .query({ name: "MunicipioInexistente" });

            expect(res.status).toBe(200);
            expect(res.body).toEqual({
                data: [],
                count: 0
            });
        });

        it("permite consultar sin filtros usando el límite por defecto (20)", async () => {
            mockSearchLocations.mockResolvedValueOnce([CORUNA, BILBAO]);

            const res = await request(app).get("/locations");

            expect(res.status).toBe(200);
            expect(res.body.count).toBe(2);
            expect(mockSearchLocations).toHaveBeenCalledWith({
                search: undefined,
                name: undefined,
                province: undefined,
                limit: 20
            });
        });

        it("rechaza limit fuera de rango o no entero con 400", async () => {
            const badLimits = ["0", "-5", "101", "abc", "1.5"];
            for (const badLimit of badLimits) {
                const res = await request(app).get("/locations").query({ limit: badLimit });
                expect(res.status).toBe(400);
                expect(res.body.message).toBe("Parámetros de búsqueda inválidos");
                expect(res.body.errors[0].field).toBe("limit");
            }
            expect(mockSearchLocations).not.toHaveBeenCalled();
        });

        it("rechaza name, province o search vacíos o demasiado largos con 400", async () => {
            const resEmptyName = await request(app).get("/locations").query({ name: "   " });
            expect(resEmptyName.status).toBe(400);
            expect(resEmptyName.body.errors[0].field).toBe("name");

            const resEmptyProvince = await request(app).get("/locations").query({ province: "" });
            expect(resEmptyProvince.status).toBe(400);
            expect(resEmptyProvince.body.errors[0].field).toBe("province");

            const resEmptySearch = await request(app).get("/locations").query({ search: "  " });
            expect(resEmptySearch.status).toBe(400);
            expect(resEmptySearch.body.errors[0].field).toBe("search");

            const resLongName = await request(app)
                .get("/locations")
                .query({ name: "a".repeat(151) });
            expect(resLongName.status).toBe(400);

            const resLongProvince = await request(app)
                .get("/locations")
                .query({ province: "a".repeat(101) });
            expect(resLongProvince.status).toBe(400);

            expect(mockSearchLocations).not.toHaveBeenCalled();
        });

        it("rechaza parámetros repetidos enviados como array con 400", async () => {
            const res = await request(app).get("/locations?name=Madrid&name=Bilbao");
            expect(res.status).toBe(400);
            expect(mockSearchLocations).not.toHaveBeenCalled();
        });

        it("devuelve 500 en JSON si falla el repositorio", async () => {
            const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
            mockSearchLocations.mockRejectedValueOnce(new Error("DB down"));

            const res = await request(app).get("/locations").query({ name: "Madrid" });

            expect(res.status).toBe(500);
            expect(res.body).toEqual({
                message: "Error interno del servidor al buscar municipios"
            });
            errorSpy.mockRestore();
        });
    });

    describe("GET /locations/:id", () => {
        it("devuelve el municipio por su ID", async () => {
            mockFindLocationById.mockResolvedValueOnce(MADRID);

            const res = await request(app).get("/locations/4215");

            expect(res.status).toBe(200);
            expect(res.body).toEqual({ data: MADRID });
            expect(mockFindLocationById).toHaveBeenCalledWith(4215);
        });

        it("devuelve 404 cuando el municipio no existe", async () => {
            mockFindLocationById.mockResolvedValueOnce(null);

            const res = await request(app).get("/locations/999999");

            expect(res.status).toBe(404);
            expect(res.body).toEqual({ message: "Municipio no encontrado" });
        });

        it("devuelve 400 cuando el ID no es un entero positivo", async () => {
            for (const badId of ["abc", "0", "-3"]) {
                const res = await request(app).get(`/locations/${badId}`);
                expect(res.status).toBe(400);
                expect(res.body.errors[0].field).toBe("id");
            }
            expect(mockFindLocationById).not.toHaveBeenCalled();
        });
    });
});
