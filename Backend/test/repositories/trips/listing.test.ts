import { describe, it, expect, vi, beforeEach } from "vitest";
import { Op } from "sequelize";

import { Location } from "../../../src/models/models.ts";
import { findMyTrips } from "../../../src/repositories/trip.repository.ts";
import type { MyTripsFilters } from "../../../src/types/trip.types.ts";


// ---------------------- MOCKS -------------------- //

const { findAndCountAllMock } = vi.hoisted(() => ({
    findAndCountAllMock: vi.fn()
}));

vi.mock("../../../src/models/models.ts", () => ({
    Trip: { findAndCountAll: findAndCountAllMock },
    Location: {}
}));


// ---------------------- DATOS DE PRUEBA -------------------- //

const carrierId = 2;

const defaultFilters: MyTripsFilters = {
    page: 1,
    limit: 20,
    sort_by: "departure_at",
    sort_order: "desc"
};

const departureFrom = new Date("2027-01-01T00:00:00.000Z");
const departureTo = new Date("2027-01-31T23:59:59.999Z");


// ---------------------- CONSULTA DE MIS VIAJES -------------------- //

describe("Repositorio de viajes - Consulta de mis viajes", () => {

    beforeEach(() => {
        vi.resetAllMocks();
        findAndCountAllMock.mockResolvedValue({ rows: [], count: 0 });
    });


    // ---------------------- PROPIEDAD DEL VIAJE -------------------- //

    it("debe consultar únicamente los viajes del transportista", async () => {

        await findMyTrips(carrierId, defaultFilters);

        expect(findAndCountAllMock).toHaveBeenCalledTimes(1);
        expect(findAndCountAllMock).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    [Op.and]: [{ carrier_id: carrierId }]
                }
            })
        );
    });


    // ---------------------- FILTROS -------------------- //

    // Comprobar cada filtro por separado y su combinación
    it.each([
        {
            name: "por estado",
            filters: { status: "completed" },
            conditions: [{ status: "completed" }]
        },
        {
            name: "por municipio de origen",
            filters: { origin_id: 1057 },
            conditions: [{ origin_id: 1057 }]
        },
        {
            name: "por municipio de destino",
            filters: { destination_id: 4455 },
            conditions: [{ destination_id: 4455 }]
        },
        {
            name: "por fecha mínima de salida",
            filters: { departure_from: departureFrom },
            conditions: [{ departure_at: { [Op.gte]: departureFrom } }]
        },
        {
            name: "por fecha máxima de salida",
            filters: { departure_to: departureTo },
            conditions: [{ departure_at: { [Op.lte]: departureTo } }]
        },
        {
            name: "por un intervalo de fechas de salida",
            filters: {
                departure_from: departureFrom,
                departure_to: departureTo
            },
            conditions: [
                { departure_at: { [Op.gte]: departureFrom } },
                { departure_at: { [Op.lte]: departureTo } }
            ]
        },
        {
            name: "por varios filtros combinados",
            filters: {
                status: "published",
                origin_id: 1057,
                destination_id: 4455
            },
            conditions: [
                { status: "published" },
                { origin_id: 1057 },
                { destination_id: 4455 }
            ]
        }
    ] satisfies {
        name: string;
        filters: Partial<MyTripsFilters>;
        conditions: object[];
    }[])("debe filtrar los viajes $name", async ({ filters, conditions }) => {

        await findMyTrips(carrierId, { ...defaultFilters, ...filters });

        expect(findAndCountAllMock).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    [Op.and]: [
                        { carrier_id: carrierId },
                        ...conditions
                    ]
                }
            })
        );
    });

    it("debe filtrar únicamente los viajes publicados y futuros", async () => {

        const now = new Date("2027-01-10T10:00:00.000Z");

        vi.useFakeTimers();
        vi.setSystemTime(now);

        try {

            await findMyTrips(carrierId, {
                ...defaultFilters,
                upcoming: true
            });

            expect(findAndCountAllMock).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: {
                        [Op.and]: [
                            { carrier_id: carrierId },
                            {
                                status: "published",
                                departure_at: { [Op.gt]: now }
                            }
                        ]
                    }
                })
            );

        } finally {
            vi.useRealTimers();
        }
    });

    it("debe permitir consultar todos los viajes si upcoming es false", async () => {

        await findMyTrips(carrierId, {
            ...defaultFilters,
            upcoming: false
        });

        expect(findAndCountAllMock).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    [Op.and]: [{ carrier_id: carrierId }]
                }
            })
        );
    });


    // ---------------------- ASOCIACIONES -------------------- //

    it("debe incluir los municipios de origen y destino", async () => {

        await findMyTrips(carrierId, defaultFilters);

        expect(findAndCountAllMock).toHaveBeenCalledWith(
            expect.objectContaining({
                include: [
                    {
                        model: Location,
                        as: "origin",
                        attributes: ["id", "name", "province"]
                    },
                    {
                        model: Location,
                        as: "destination",
                        attributes: ["id", "name", "province"]
                    }
                ]
            })
        );
    });


    // ---------------------- ORDENACIÓN -------------------- //

    // Comprobar los tres campos de ordenación en ambas direcciones
    it.each([
        {
            sort_by: "departure_at",
            sort_order: "desc",
            orderBy: ["departure_at", "DESC"]
        },
        {
            sort_by: "departure_at",
            sort_order: "asc",
            orderBy: ["departure_at", "ASC"]
        },
        {
            sort_by: "origin",
            sort_order: "asc",
            orderBy: [{ model: Location, as: "origin" }, "name", "ASC"]
        },
        {
            sort_by: "origin",
            sort_order: "desc",
            orderBy: [{ model: Location, as: "origin" }, "name", "DESC"]
        },
        {
            sort_by: "destination",
            sort_order: "asc",
            orderBy: [{ model: Location, as: "destination" }, "name", "ASC"]
        },
        {
            sort_by: "destination",
            sort_order: "desc",
            orderBy: [{ model: Location, as: "destination" }, "name", "DESC"]
        }
    ] satisfies {
        sort_by: MyTripsFilters["sort_by"];
        sort_order: MyTripsFilters["sort_order"];
        orderBy: unknown[];
    }[])("debe ordenar los viajes por $sort_by en orden $sort_order", async ({
        sort_by,
        sort_order,
        orderBy
    }) => {

        await findMyTrips(carrierId, {
            ...defaultFilters,
            sort_by,
            sort_order
        });

        // Comprobar también el criterio de desempate
        expect(findAndCountAllMock).toHaveBeenCalledWith(
            expect.objectContaining({
                order: [orderBy, ["id", "DESC"]]
            })
        );
    });


    // ---------------------- PAGINACIÓN -------------------- //

    it.each([
        { page: 1, limit: 20, offset: 0 },
        { page: 3, limit: 10, offset: 20 }
    ])("debe paginar correctamente la página $page con límite $limit", async ({
        page,
        limit,
        offset
    }) => {

        await findMyTrips(carrierId, {
            ...defaultFilters,
            page,
            limit
        });

        expect(findAndCountAllMock).toHaveBeenCalledWith(
            expect.objectContaining({ limit, offset })
        );
    });


    // ---------------------- RESULTADOS -------------------- //

    it("debe devolver los viajes encontrados y el total de resultados", async () => {

        const result = {
            rows: [
                { id: 21, carrier_id: carrierId },
                { id: 22, carrier_id: carrierId }
            ],
            count: 35
        };

        findAndCountAllMock.mockResolvedValue(result);

        expect(await findMyTrips(carrierId, defaultFilters)).toEqual(result);
    });

    it("debe devolver un array vacío cuando no existen resultados", async () => {

        expect(await findMyTrips(carrierId, defaultFilters)).toEqual({
            rows: [],
            count: 0
        });
    });


    // ---------------------- GESTIÓN DE ERRORES -------------------- //

    it("debe propagar los errores producidos durante la consulta", async () => {

        const error = new Error("Error de conexión");

        findAndCountAllMock.mockRejectedValue(error);

        await expect(findMyTrips(carrierId, defaultFilters)).rejects.toBe(error);
    });

});
