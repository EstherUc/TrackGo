import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";

import { findPublicTrips } from "../../src/repositories/trip-search.repository.ts";


// ---------------------- MOCKS -------------------- //

// Simular el repositorio de búsqueda pública
vi.mock("../../src/repositories/trip-search.repository.ts", () => ({
    findPublicTrips: vi.fn()
}));

const findPublicTripsMock = vi.mocked(findPublicTrips);

const { default: router } = await import("../../src/routes/router.ts");
const { errorHandler } = await import("../../src/middlewares/error.middleware.ts");


// ---------------------- APLICACIÓN DE PRUEBA -------------------- //

const app = express();
app.use(express.json());
app.use("/", router);
app.use(errorHandler);


// ---------------------- DATOS DE PRUEBA -------------------- //

// Viaje público tal como lo devuelve el repositorio (sin datos privados)
const PUBLIC_TRIP = {
    id: 10,
    pickup_point: "Calle Mayor 1, Madrid",
    delivery_point: "Gran Vía 2, Bilbao",
    departure_at: "2027-02-01T08:00:00.000Z",
    arrival_at: "2027-02-01T14:00:00.000Z",
    capacity_l: 5000,
    capacity_g: 2000000,
    price_per_m3_cents: 4500,
    min_price_cents: 1500,
    status: "published",
    origin: { id: 4215, name: "Madrid", province: "Madrid" },
    destination: { id: 1120, name: "Bilbao", province: "Bizkaia" },
    carrier: { id: 2, name: "Laura Martín", company_name: "Transportes Martín" }
};


beforeEach(() => {

    vi.clearAllMocks();

    findPublicTripsMock.mockResolvedValue({ rows: [PUBLIC_TRIP], count: 1 } as never);
});


// ---------------------- BÚSQUEDA PÚBLICA -------------------- //

describe("GET /trips", () => {

    it("es público y devuelve los viajes con los metadatos de paginación", async () => {

        const res = await request(app).get("/trips");

        expect(res.status).toBe(200);
        expect(res.body).toEqual({
            data: [PUBLIC_TRIP],
            pagination: { page: 1, limit: 20, total: 1, total_pages: 1 }
        });

        expect(findPublicTripsMock).toHaveBeenCalledWith({ page: 1, limit: 20 });
    });


    it("devuelve 200 y lista vacía cuando no hay coincidencias", async () => {

        findPublicTripsMock.mockResolvedValue({ rows: [], count: 0 } as never);

        const res = await request(app).get("/trips?origin_id=4215");

        expect(res.status).toBe(200);
        expect(res.body).toEqual({
            data: [],
            pagination: { page: 1, limit: 20, total: 0, total_pages: 0 }
        });
    });


    it("pasa al repositorio los filtros de origen, destino y fechas convertidos", async () => {

        const res = await request(app).get(
            "/trips?origin_id=4215&destination_id=1120" +
            "&departure_from=2027-01-15T00:00:00Z&departure_to=2027-01-18T23:59:59%2B01:00" +
            "&page=2&limit=5"
        );

        expect(res.status).toBe(200);
        expect(findPublicTripsMock).toHaveBeenCalledWith({
            origin_id: 4215,
            destination_id: 1120,
            departure_from: new Date("2027-01-15T00:00:00Z"),
            departure_to: new Date("2027-01-18T23:59:59+01:00"),
            page: 2,
            limit: 5
        });
    });


    it("no expone password_hash ni datos privados del transportista", async () => {

        const res = await request(app).get("/trips");

        const body = JSON.stringify(res.body);

        for (const privateField of ["password_hash", "email", "verified_by", "verification_status"]) {
            expect(body).not.toContain(privateField);
        }

        expect(Object.keys(res.body.data[0].carrier).sort()).toEqual(["company_name", "id", "name"]);
    });


    it("devuelve 400 si la fecha inicial es posterior a la fecha final", async () => {

        const res = await request(app).get(
            "/trips?departure_from=2027-01-20T00:00:00Z&departure_to=2027-01-15T23:59:59Z"
        );

        expect(res.status).toBe(400);
        expect(res.body).toEqual({ error: "La fecha inicial no puede ser posterior a la fecha final" });
        expect(findPublicTripsMock).not.toHaveBeenCalled();
    });


    it.each([
        ["origin_id=abc", "El identificador del municipio de origen debe ser un entero positivo válido"],
        ["origin_id=0", "El identificador del municipio de origen debe ser un entero positivo válido"],
        ["origin_id=-3", "El identificador del municipio de origen debe ser un entero positivo válido"],
        ["origin_id=1.5", "El identificador del municipio de origen debe ser un entero positivo válido"],
        ["origin_id=2147483648", "El identificador del municipio de origen debe ser un entero positivo válido"],
        ["destination_id=abc", "El identificador del municipio de destino debe ser un entero positivo válido"],
        ["destination_id=0", "El identificador del municipio de destino debe ser un entero positivo válido"],
        ["departure_from=ayer", "La fecha inicial debe incluir fecha, hora y zona horaria"],
        ["departure_from=2027-01-15", "La fecha inicial debe incluir fecha, hora y zona horaria"],
        ["departure_from=2027-01-15T00:00:00", "La fecha inicial debe incluir fecha, hora y zona horaria"],
        ["departure_from=2027-02-30T00:00:00Z", "La fecha inicial no es válida"],
        ["departure_to=2027-13-01T00:00:00Z", "La fecha final no es válida"],
        ["departure_to=manana", "La fecha final debe incluir fecha, hora y zona horaria"],
        ["page=0", "El número de página debe ser un entero positivo válido"],
        ["page=abc", "El número de página debe ser un entero positivo válido"],
        ["limit=0", "El límite de resultados debe ser un entero entre 1 y 100"],
        ["limit=101", "El límite de resultados debe ser un entero entre 1 y 100"],
        ["limit=2.5", "El límite de resultados debe ser un entero entre 1 y 100"]
    ])("rechaza %s con 400", async (queryString, message) => {

        const res = await request(app).get("/trips?" + queryString);

        expect(res.status).toBe(400);
        expect(res.body).toEqual({ error: message });
        expect(findPublicTripsMock).not.toHaveBeenCalled();
    });


    it("rechaza parámetros repetidos enviados como array con 400", async () => {

        const res = await request(app).get("/trips?origin_id=1&origin_id=2");

        expect(res.status).toBe(400);
        expect(res.body).toHaveProperty("error");
        expect(findPublicTripsMock).not.toHaveBeenCalled();
    });


    it("acepta los límites de paginación permitidos", async () => {

        const res = await request(app).get("/trips?page=1&limit=100");

        expect(res.status).toBe(200);
        expect(findPublicTripsMock).toHaveBeenCalledWith({ page: 1, limit: 100 });
    });


    it("devuelve 500 en JSON si falla el repositorio", async () => {

        findPublicTripsMock.mockRejectedValue(new Error("fallo de base de datos"));

        const res = await request(app).get("/trips");

        expect(res.status).toBe(500);
        expect(res.body).toEqual({ error: "Error interno del servidor" });
    });


    it("mantiene el 401 de GET /trips/my-trips sin sesión", async () => {

        const res = await request(app).get("/trips/my-trips");

        expect(res.status).toBe(401);
    });

});

// ---------------------- FILTROS DE CAPACIDAD DISPONIBLE (P1-05) -------------------- //

describe("GET /trips: filtros de capacidad disponible", () => {

    it("pasa al servicio el volumen y el peso mínimos disponibles como números", async () => {

        const res = await request(app).get("/trips?min_volume_l=1500&min_weight_g=250000");

        expect(res.status).toBe(200);
        expect(findPublicTripsMock).toHaveBeenCalledWith({
            min_volume_l: 1500,
            min_weight_g: 250000,
            page: 1,
            limit: 20
        });
    });


    it("combina los filtros de capacidad con origen, destino, fechas y paginación", async () => {

        const res = await request(app).get(
            "/trips?origin_id=4215&destination_id=1120&departure_from=2027-01-15T00:00:00Z" +
            "&min_volume_l=1500&min_weight_g=250000&page=2&limit=5"
        );

        expect(res.status).toBe(200);
        expect(findPublicTripsMock).toHaveBeenCalledWith({
            origin_id: 4215,
            destination_id: 1120,
            departure_from: new Date("2027-01-15T00:00:00Z"),
            min_volume_l: 1500,
            min_weight_g: 250000,
            page: 2,
            limit: 5
        });
    });


    it("acepta el valor mínimo 1 y el máximo entero de PostgreSQL", async () => {

        const res = await request(app).get("/trips?min_volume_l=1&min_weight_g=2147483647");

        expect(res.status).toBe(200);
        expect(findPublicTripsMock).toHaveBeenCalledWith({
            min_volume_l: 1,
            min_weight_g: 2147483647,
            page: 1,
            limit: 20
        });
    });


    it("devuelve los metadatos de paginación con el total filtrado por capacidad", async () => {

        findPublicTripsMock.mockResolvedValue({ rows: [PUBLIC_TRIP], count: 3 } as never);

        const res = await request(app).get("/trips?min_volume_l=1500&limit=2");

        expect(res.status).toBe(200);
        expect(res.body.pagination).toEqual({ page: 1, limit: 2, total: 3, total_pages: 2 });
    });


    it("devuelve 200 y lista vacía cuando ningún viaje tiene capacidad suficiente", async () => {

        findPublicTripsMock.mockResolvedValue({ rows: [], count: 0 } as never);

        const res = await request(app).get("/trips?min_weight_g=250000");

        expect(res.status).toBe(200);
        expect(res.body).toEqual({
            data: [],
            pagination: { page: 1, limit: 20, total: 0, total_pages: 0 }
        });
    });


    it.each([
        ["min_volume_l=0", "El volumen mínimo disponible debe ser un entero positivo válido"],
        ["min_volume_l=-5", "El volumen mínimo disponible debe ser un entero positivo válido"],
        ["min_volume_l=2.5", "El volumen mínimo disponible debe ser un entero positivo válido"],
        ["min_volume_l=abc", "El volumen mínimo disponible debe ser un entero positivo válido"],
        ["min_volume_l=2147483648", "El volumen mínimo disponible debe ser un entero positivo válido"],
        ["min_weight_g=0", "El peso mínimo disponible debe ser un entero positivo válido"],
        ["min_weight_g=-1", "El peso mínimo disponible debe ser un entero positivo válido"],
        ["min_weight_g=1.5", "El peso mínimo disponible debe ser un entero positivo válido"],
        ["min_weight_g=abc", "El peso mínimo disponible debe ser un entero positivo válido"],
        ["min_weight_g=2147483648", "El peso mínimo disponible debe ser un entero positivo válido"]
    ])("rechaza %s con 400", async (queryString, message) => {

        const res = await request(app).get("/trips?" + queryString);

        expect(res.status).toBe(400);
        expect(res.body).toEqual({ error: message });
        expect(findPublicTripsMock).not.toHaveBeenCalled();
    });


    it("rechaza un filtro de capacidad repetido con 400", async () => {

        const res = await request(app).get("/trips?min_volume_l=10&min_volume_l=20");

        expect(res.status).toBe(400);
        expect(res.body).toEqual({ error: "El volumen mínimo disponible no es válido" });
        expect(findPublicTripsMock).not.toHaveBeenCalled();
    });

});
