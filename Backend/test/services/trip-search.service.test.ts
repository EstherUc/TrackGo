import { describe, it, expect, vi, beforeEach } from "vitest";

import { findPublicTrips } from "../../src/repositories/trip-search.repository.ts";
import { searchTrips } from "../../src/services/trip-search.service.ts";
import { HttpError } from "../../src/utils/HttpError.ts";


// ---------------------- MOCKS -------------------- //

// Simular el repositorio de búsqueda pública
vi.mock("../../src/repositories/trip-search.repository.ts", () => ({
    findPublicTrips: vi.fn()
}));

const findPublicTripsMock = vi.mocked(findPublicTrips);


beforeEach(() => {

    vi.clearAllMocks();

    findPublicTripsMock.mockResolvedValue({ rows: [], count: 0 } as never);
});


// ---------------------- VALORES PREDETERMINADOS -------------------- //

describe("searchTrips: valores predeterminados", () => {

    it("usa page 1 y limit 20 cuando no se indican", async () => {

        await searchTrips({});

        expect(findPublicTripsMock).toHaveBeenCalledWith({ page: 1, limit: 20 });
    });


    it("respeta page y limit recibidos y conserva los filtros", async () => {

        const departureFrom = new Date("2027-01-15T00:00:00.000Z");

        await searchTrips({ origin_id: 4215, departure_from: departureFrom, page: 2, limit: 5 });

        expect(findPublicTripsMock).toHaveBeenCalledWith({
            origin_id: 4215,
            departure_from: departureFrom,
            page: 2,
            limit: 5
        });
    });

});


// ---------------------- RESPUESTA PAGINADA -------------------- //

describe("searchTrips: respuesta paginada", () => {

    it("devuelve data y los metadatos de paginación", async () => {

        const rows = [{ id: 1 }, { id: 2 }];

        findPublicTripsMock.mockResolvedValue({ rows, count: 25 } as never);

        const result = await searchTrips({ page: 2, limit: 10 });

        expect(result).toEqual({
            data: rows,
            pagination: {
                page: 2,
                limit: 10,
                total: 25,
                total_pages: 3
            }
        });
    });


    it("devuelve lista vacía y total 0 cuando no hay coincidencias", async () => {

        const result = await searchTrips({});

        expect(result).toEqual({
            data: [],
            pagination: {
                page: 1,
                limit: 20,
                total: 0,
                total_pages: 0
            }
        });
    });

});


// ---------------------- REGLAS DE LOS FILTROS -------------------- //

describe("searchTrips: reglas de los filtros", () => {

    it("rechaza con 400 una fecha inicial posterior a la fecha final", async () => {

        const promise = searchTrips({
            departure_from: new Date("2027-01-20T00:00:00.000Z"),
            departure_to: new Date("2027-01-15T23:59:59.000Z")
        });

        await expect(promise).rejects.toBeInstanceOf(HttpError);
        await expect(promise).rejects.toMatchObject({
            status: 400,
            message: "La fecha inicial no puede ser posterior a la fecha final"
        });

        expect(findPublicTripsMock).not.toHaveBeenCalled();
    });


    it("acepta una fecha inicial igual a la fecha final", async () => {

        const sameDate = new Date("2027-01-15T00:00:00.000Z");

        await searchTrips({ departure_from: sameDate, departure_to: sameDate });

        expect(findPublicTripsMock).toHaveBeenCalledTimes(1);
    });


    it("propaga los errores del repositorio", async () => {

        const error = new Error("fallo de base de datos");

        findPublicTripsMock.mockRejectedValue(error);

        await expect(searchTrips({})).rejects.toBe(error);
    });

});

// ---------------------- FILTROS DE CAPACIDAD DISPONIBLE (P1-05) -------------------- //

describe("searchTrips: filtros de capacidad disponible", () => {

    it("pasa al repositorio el volumen y el peso mínimos disponibles junto con el resto de filtros", async () => {

        await searchTrips({ origin_id: 4215, min_volume_l: 1500, min_weight_g: 250000, page: 2, limit: 5 });

        expect(findPublicTripsMock).toHaveBeenCalledWith({
            origin_id: 4215,
            min_volume_l: 1500,
            min_weight_g: 250000,
            page: 2,
            limit: 5
        });
    });


    it("calcula la paginación con el total de viajes que cumplen el filtro de capacidad", async () => {

        const rows = [{ id: 1 }, { id: 2 }];

        findPublicTripsMock.mockResolvedValue({ rows, count: 5 } as never);

        const result = await searchTrips({ min_volume_l: 1500, page: 1, limit: 2 });

        expect(result).toEqual({
            data: rows,
            pagination: {
                page: 1,
                limit: 2,
                total: 5,
                total_pages: 3
            }
        });
    });


    it("devuelve lista vacía y total 0 cuando ningún viaje tiene capacidad suficiente", async () => {

        const result = await searchTrips({ min_weight_g: 250000 });

        expect(result).toEqual({
            data: [],
            pagination: {
                page: 1,
                limit: 20,
                total: 0,
                total_pages: 0
            }
        });
    });

});
