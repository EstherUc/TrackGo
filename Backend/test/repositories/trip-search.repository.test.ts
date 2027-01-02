import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Op } from "sequelize";

import { Location, User } from "../../src/models/models.ts";

import { findPublicTrips } from "../../src/repositories/trip-search.repository.ts";

import type { TripSearchFilters } from "../../src/types/trip-search.types.ts";


// ---------------------- MOCKS -------------------- //

// Simular la consulta de Sequelize utilizada por el repositorio
const { findAndCountAllMock } = vi.hoisted(() => ({
    findAndCountAllMock: vi.fn()
}));


// Simular los modelos para no consultar la base de datos real
vi.mock("../../src/models/models.ts", () => ({

    Trip: {
        findAndCountAll: findAndCountAllMock
    },

    User: {},

    Location: {}

}));


// ---------------------- DATOS DE PRUEBA -------------------- //

const NOW = new Date("2027-01-10T12:00:00.000Z");

// Filtros predeterminados (sin filtros opcionales, primera página)
const defaultFilters: TripSearchFilters = {
    page: 1,
    limit: 20
};


// Obtener las opciones con las que se llamó a findAndCountAll
function getQueryOptions() {

    expect(findAndCountAllMock).toHaveBeenCalledTimes(1);

    return findAndCountAllMock.mock.calls[0][0];
}


// Obtener la lista de condiciones combinadas con AND
function getConditions(): Record<PropertyKey, unknown>[] {

    const options = getQueryOptions();

    return options.where[Op.and];
}


beforeEach(() => {

    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    findAndCountAllMock.mockResolvedValue({ rows: [], count: 0 });
});


afterEach(() => {

    vi.useRealTimers();
});


// ---------------------- VISIBILIDAD -------------------- //

describe("findPublicTrips: visibilidad", () => {

    it("consulta solo viajes publicados con salida posterior al momento actual", async () => {

        await findPublicTrips(defaultFilters);

        const conditions = getConditions();

        expect(conditions).toContainEqual({ status: "published" });
        expect(conditions).toContainEqual({ departure_at: { [Op.gt]: NOW } });
    });


    it("devuelve las filas y el total de la consulta", async () => {

        const rows = [{ id: 1 }];

        findAndCountAllMock.mockResolvedValue({ rows, count: 7 });

        const result = await findPublicTrips(defaultFilters);

        expect(result.rows).toBe(rows);
        expect(result.count).toBe(7);
    });

});


// ---------------------- FILTROS -------------------- //

describe("findPublicTrips: filtros", () => {

    it("no añade condiciones de origen, destino ni fechas si no se envían filtros", async () => {

        await findPublicTrips(defaultFilters);

        expect(getConditions()).toHaveLength(2);
    });


    it("filtra por municipio exacto de origen", async () => {

        await findPublicTrips({ ...defaultFilters, origin_id: 4215 });

        expect(getConditions()).toContainEqual({ origin_id: 4215 });
    });


    it("filtra por municipio exacto de destino", async () => {

        await findPublicTrips({ ...defaultFilters, destination_id: 1120 });

        expect(getConditions()).toContainEqual({ destination_id: 1120 });
    });


    it("filtra por fecha mínima de salida (incluida)", async () => {

        const departureFrom = new Date("2027-01-15T00:00:00.000Z");

        await findPublicTrips({ ...defaultFilters, departure_from: departureFrom });

        expect(getConditions()).toContainEqual({ departure_at: { [Op.gte]: departureFrom } });
    });


    it("filtra por fecha máxima de salida (incluida)", async () => {

        const departureTo = new Date("2027-01-18T23:59:59.000Z");

        await findPublicTrips({ ...defaultFilters, departure_to: departureTo });

        expect(getConditions()).toContainEqual({ departure_at: { [Op.lte]: departureTo } });
    });


    it("combina todos los filtros manteniendo la visibilidad pública", async () => {

        const departureFrom = new Date("2027-01-15T00:00:00.000Z");
        const departureTo = new Date("2027-01-18T23:59:59.000Z");

        await findPublicTrips({
            origin_id: 4215,
            destination_id: 1120,
            departure_from: departureFrom,
            departure_to: departureTo,
            page: 1,
            limit: 20
        });

        expect(getConditions()).toEqual([
            { status: "published" },
            { departure_at: { [Op.gt]: NOW } },
            { origin_id: 4215 },
            { destination_id: 1120 },
            { departure_at: { [Op.gte]: departureFrom } },
            { departure_at: { [Op.lte]: departureTo } }
        ]);
    });

});


// ---------------------- ORDENACIÓN Y PAGINACIÓN -------------------- //

describe("findPublicTrips: ordenación y paginación", () => {

    it("ordena por la salida más próxima y desempata por id ascendente", async () => {

        await findPublicTrips(defaultFilters);

        expect(getQueryOptions().order).toEqual([
            ["departure_at", "ASC"],
            ["id", "ASC"]
        ]);
    });


    it("aplica el límite y calcula el desplazamiento de la página solicitada", async () => {

        await findPublicTrips({ page: 3, limit: 10 });

        const options = getQueryOptions();

        expect(options.limit).toBe(10);
        expect(options.offset).toBe(20);
    });


    it("no se desplaza en la primera página", async () => {

        await findPublicTrips(defaultFilters);

        expect(getQueryOptions().offset).toBe(0);
    });

});


// ---------------------- DATOS DEVUELTOS -------------------- //

describe("findPublicTrips: datos devueltos", () => {

    it("incluye los municipios de origen y destino con id, nombre y provincia", async () => {

        await findPublicTrips(defaultFilters);

        const include = getQueryOptions().include;

        expect(include).toContainEqual({
            model: Location,
            as: "origin",
            attributes: ["id", "name", "province"]
        });

        expect(include).toContainEqual({
            model: Location,
            as: "destination",
            attributes: ["id", "name", "province"]
        });
    });


    it("incluye solo el id y el nombre público del transportista", async () => {

        await findPublicTrips(defaultFilters);

        const include = getQueryOptions().include;

        expect(include).toContainEqual({
            model: User,
            as: "carrier",
            attributes: ["id", "name", "company_name"]
        });
    });


    it("no selecciona datos privados del transportista", async () => {

        await findPublicTrips(defaultFilters);

        const carrierInclude = getQueryOptions().include.find(
            (item: { as: string }) => item.as === "carrier"
        );

        for (const privateField of ["password_hash", "email", "role", "verification_status", "verified_by"]) {
            expect(carrierInclude.attributes).not.toContain(privateField);
        }
    });


    it("selecciona solo los campos públicos del viaje", async () => {

        await findPublicTrips(defaultFilters);

        expect(getQueryOptions().attributes).toEqual([
            "id",
            "pickup_point",
            "delivery_point",
            "departure_at",
            "arrival_at",
            "capacity_l",
            "capacity_g",
            "price_per_m3_cents",
            "min_price_cents",
            "status"
        ]);
    });

});

// ---------------------- FILTROS DE CAPACIDAD DISPONIBLE (P1-05) -------------------- //

// Obtener el SQL de las condiciones literales añadidas a la búsqueda
function getLiteralConditions(): string[] {

    return getConditions()
        .filter((condition) => typeof (condition as { val?: unknown }).val === "string")
        .map((condition) => (condition as { val: string }).val);
}


// SQL esperado de la capacidad comprometida de un viaje (reservas confirmed, in_transit y delivered)
function committedSql(column: "volume_l" | "weight_g"): string {

    return 'COALESCE((SELECT SUM("committed_bookings"."' + column + '") FROM "bookings" AS "committed_bookings"' +
        ' WHERE "committed_bookings"."trip_id" = "Trip"."id"' +
        ' AND "committed_bookings"."status" IN (\'confirmed\', \'in_transit\', \'delivered\')), 0)';
}


describe("findPublicTrips: filtros de capacidad disponible", () => {

    it("no añade condiciones de capacidad si no se envían filtros de volumen ni de peso", async () => {

        await findPublicTrips(defaultFilters);

        expect(getConditions()).toHaveLength(2);
        expect(getLiteralConditions()).toHaveLength(0);
    });


    it("filtra por volumen disponible: capacidad en litros menos el volumen comprometido", async () => {

        await findPublicTrips({ ...defaultFilters, min_volume_l: 1500 });

        expect(getLiteralConditions()).toEqual([
            '("Trip"."capacity_l" - ' + committedSql("volume_l") + ') >= 1500'
        ]);
    });


    it("filtra por peso disponible: capacidad en gramos menos el peso comprometido", async () => {

        await findPublicTrips({ ...defaultFilters, min_weight_g: 250000 });

        expect(getLiteralConditions()).toEqual([
            '("Trip"."capacity_g" - ' + committedSql("weight_g") + ') >= 250000'
        ]);
    });


    it("exige a la vez el volumen y el peso disponibles cuando se envían los dos filtros", async () => {

        await findPublicTrips({ ...defaultFilters, min_volume_l: 1500, min_weight_g: 250000 });

        expect(getLiteralConditions()).toEqual([
            '("Trip"."capacity_l" - ' + committedSql("volume_l") + ') >= 1500',
            '("Trip"."capacity_g" - ' + committedSql("weight_g") + ') >= 250000'
        ]);
    });


    it("incluye el límite exacto: basta con que la capacidad disponible sea igual a la pedida", async () => {

        await findPublicTrips({ ...defaultFilters, min_volume_l: 1 });

        expect(getLiteralConditions()[0]).toMatch(/ >= 1$/);
        expect(getLiteralConditions()[0]).not.toContain(" > 1");
    });


    it("solo descuenta reservas confirmadas, en tránsito o entregadas", async () => {

        await findPublicTrips({ ...defaultFilters, min_volume_l: 10, min_weight_g: 10 });

        for (const sql of getLiteralConditions()) {
            expect(sql).toContain("IN ('confirmed', 'in_transit', 'delivered')");
            for (const freeStatus of ["pending", "rejected", "cancelled"]) {
                expect(sql).not.toContain("'" + freeStatus + "'");
            }
        }
    });


    it("combina los filtros de capacidad con los de origen, destino y fechas manteniendo la visibilidad pública", async () => {

        const departureFrom = new Date("2027-01-15T00:00:00.000Z");

        await findPublicTrips({
            origin_id: 4215,
            destination_id: 1120,
            departure_from: departureFrom,
            min_volume_l: 1500,
            min_weight_g: 250000,
            page: 1,
            limit: 20
        });

        const conditions = getConditions();

        expect(conditions).toHaveLength(7);
        expect(conditions.slice(0, 5)).toEqual([
            { status: "published" },
            { departure_at: { [Op.gt]: NOW } },
            { origin_id: 4215 },
            { destination_id: 1120 },
            { departure_at: { [Op.gte]: departureFrom } }
        ]);
        expect(getLiteralConditions()).toHaveLength(2);
    });


    it("mantiene el filtro, la ordenación y la paginación en la misma consulta a la base de datos", async () => {

        await findPublicTrips({ ...defaultFilters, min_volume_l: 1500, page: 2, limit: 10 });

        const options = getQueryOptions();

        expect(findAndCountAllMock).toHaveBeenCalledTimes(1);
        expect(options.where[Op.and]).toHaveLength(3);
        expect(options.order).toEqual([
            ["departure_at", "ASC"],
            ["id", "ASC"]
        ]);
        expect(options.limit).toBe(10);
        expect(options.offset).toBe(10);
    });


    it("no une las reservas a la consulta, para no duplicar viajes ni alterar el total", async () => {

        await findPublicTrips({ ...defaultFilters, min_volume_l: 1500, min_weight_g: 250000 });

        const include = getQueryOptions().include as { as: string }[];

        expect(include.map((item) => item.as)).toEqual(["origin", "destination", "carrier"]);
    });


    it("devuelve el total calculado por la base de datos con el filtro de capacidad aplicado", async () => {

        findAndCountAllMock.mockResolvedValue({ rows: [{ id: 3 }], count: 4 });

        const result = await findPublicTrips({ ...defaultFilters, min_weight_g: 1000, page: 1, limit: 2 });

        expect(result.count).toBe(4);
    });


    it("no cambia los campos devueltos al filtrar por capacidad", async () => {

        await findPublicTrips({ ...defaultFilters, min_volume_l: 1500 });

        expect(getQueryOptions().attributes).toEqual([
            "id",
            "pickup_point",
            "delivery_point",
            "departure_at",
            "arrival_at",
            "capacity_l",
            "capacity_g",
            "price_per_m3_cents",
            "min_price_cents",
            "status"
        ]);
    });

});
