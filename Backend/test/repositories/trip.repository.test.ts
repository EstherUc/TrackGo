import { describe, it, expect, vi, beforeEach } from "vitest";
import { Op } from "sequelize";

import { Location } from "../../src/models/models.ts";
import { findMyTrips } from "../../src/repositories/trip.repository.ts";
import type { MyTripsFilters } from "../../src/types/trip.types.ts";



// ---------------------- MOCKS -------------------- //

// Simular el método de Sequelize que consulta y cuenta los viajes
const { findAndCountAllMock } = vi.hoisted(() => ({
    findAndCountAllMock: vi.fn()
}));


// Simular los modelos para no consultar la base de datos real
vi.mock("../../src/models/models.ts", () => ({

    Trip: {
        findAndCountAll: findAndCountAllMock,
        create: vi.fn()
    },

    User: {
        findByPk: vi.fn()
    },

    Location: {}

}));



// ---------------------- DATOS DE PRUEBA -------------------- //

// Identificador del transportista
const carrierId = 2;


// Filtros predeterminados
const defaultFilters: MyTripsFilters = {
    page: 1,
    limit: 20,
    sort_by: "departure_at",
    sort_order: "desc"
};



// ---------------------- TESTS DEL REPOSITORIO -------------------- //

describe("Repositorio de viajes - Consulta de mis viajes", () => {

    beforeEach(() => {

        // Reiniciar los mocks antes de cada test
        vi.resetAllMocks();

        // Simular una consulta sin resultados
        findAndCountAllMock.mockResolvedValue({
            rows: [],
            count: 0
        });
    });



    // ---------------------- PROPIEDAD DEL VIAJE -------------------- //

    it("debe consultar únicamente los viajes del transportista", async () => {

        // Ejecutar el repositorio
        await findMyTrips(carrierId, defaultFilters);

        // Comprobar que se realiza una única llamada al modelo
        expect(findAndCountAllMock).toHaveBeenCalledTimes(1);

        // Comprobar que la consulta incluye el identificador del transportista
        expect(findAndCountAllMock).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    [Op.and]: [
                        { carrier_id: carrierId }
                    ]
                }
            })
        );
    });



    // ---------------------- FILTROS -------------------- //

    it("debe filtrar los viajes por estado", async () => {

        await findMyTrips(carrierId, {
            ...defaultFilters,
            status: "completed"
        });

        expect(findAndCountAllMock).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    [Op.and]: [
                        { carrier_id: carrierId },
                        { status: "completed" }
                    ]
                }
            })
        );
    });


    it("debe filtrar los viajes por municipio de origen", async () => {

        await findMyTrips(carrierId, {
            ...defaultFilters,
            origin_id: 1057
        });

        expect(findAndCountAllMock).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    [Op.and]: [
                        { carrier_id: carrierId },
                        { origin_id: 1057 }
                    ]
                }
            })
        );
    });


    it("debe filtrar los viajes por municipio de destino", async () => {

        await findMyTrips(carrierId, {
            ...defaultFilters,
            destination_id: 4455
        });

        expect(findAndCountAllMock).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    [Op.and]: [
                        { carrier_id: carrierId },
                        { destination_id: 4455 }
                    ]
                }
            })
        );
    });


    it("debe filtrar los viajes por un intervalo de fechas de salida", async () => {

        // Preparar las fechas del intervalo
        const departureFrom = new Date("2027-01-01T00:00:00.000Z");
        const departureTo = new Date("2027-01-31T23:59:59.999Z");

        await findMyTrips(carrierId, {
            ...defaultFilters,
            departure_from: departureFrom,
            departure_to: departureTo
        });

        // Comprobar que ambos límites son inclusivos
        expect(findAndCountAllMock).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    [Op.and]: [
                        { carrier_id: carrierId },
                        {
                            departure_at: {
                                [Op.gte]: departureFrom
                            }
                        },
                        {
                            departure_at: {
                                [Op.lte]: departureTo
                            }
                        }
                    ]
                }
            })
        );
    });


    it("debe filtrar únicamente los viajes publicados y futuros", async () => {

        // Fijar la fecha y hora actual para obtener un resultado determinista
        const now = new Date("2027-01-10T10:00:00.000Z");

        vi.useFakeTimers();
        vi.setSystemTime(now);

        try {

            await findMyTrips(carrierId, {
                ...defaultFilters,
                upcoming: true
            });

            // Comprobar que el viaje debe estar publicado
            // y tener una salida posterior al momento actual
            expect(findAndCountAllMock).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: {
                        [Op.and]: [
                            { carrier_id: carrierId },
                            {
                                status: "published",
                                departure_at: {
                                    [Op.gt]: now
                                }
                            }
                        ]
                    }
                })
            );

        } finally {

            // Restaurar el reloj real al finalizar el test
            vi.useRealTimers();
        }
    });


    it("debe permitir consultar todos los viajes si upcoming es false", async () => {

        await findMyTrips(carrierId, {
            ...defaultFilters,
            upcoming: false
        });

        // Comprobar que no se restringen los estados ni las fechas de salida
        expect(findAndCountAllMock).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    [Op.and]: [
                        { carrier_id: carrierId }
                    ]
                }
            })
        );
    });


    it("debe combinar varios filtros en una misma consulta", async () => {

        await findMyTrips(carrierId, {
            ...defaultFilters,
            status: "published",
            origin_id: 1057,
            destination_id: 4455
        });

        // Comprobar que todas las condiciones se aplican conjuntamente
        expect(findAndCountAllMock).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    [Op.and]: [
                        { carrier_id: carrierId },
                        { status: "published" },
                        { origin_id: 1057 },
                        { destination_id: 4455 }
                    ]
                }
            })
        );
    });



    // ---------------------- ASOCIACIONES -------------------- //

    it("debe incluir los municipios de origen y destino", async () => {

        await findMyTrips(carrierId, defaultFilters);

        // Comprobar que se recuperan los datos necesarios de ambos municipios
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

    it("debe ordenar los viajes por fecha de salida descendente", async () => {

        await findMyTrips(carrierId, defaultFilters);

        expect(findAndCountAllMock).toHaveBeenCalledWith(
            expect.objectContaining({
                order: [
                    ["departure_at", "DESC"],
                    ["id", "DESC"]
                ]
            })
        );
    });


    it("debe ordenar los viajes por fecha de salida ascendente", async () => {

        await findMyTrips(carrierId, {
            ...defaultFilters,
            sort_order: "asc"
        });

        expect(findAndCountAllMock).toHaveBeenCalledWith(
            expect.objectContaining({
                order: [
                    ["departure_at", "ASC"],
                    ["id", "DESC"]
                ]
            })
        );
    });


    it("debe ordenar los viajes por municipio de origen", async () => {

        await findMyTrips(carrierId, {
            ...defaultFilters,
            sort_by: "origin",
            sort_order: "asc"
        });

        expect(findAndCountAllMock).toHaveBeenCalledWith(
            expect.objectContaining({
                order: [
                    [
                        { model: Location, as: "origin" },
                        "name",
                        "ASC"
                    ],
                    ["id", "DESC"]
                ]
            })
        );
    });


    it("debe ordenar los viajes por municipio de destino", async () => {

        await findMyTrips(carrierId, {
            ...defaultFilters,
            sort_by: "destination",
            sort_order: "desc"
        });

        expect(findAndCountAllMock).toHaveBeenCalledWith(
            expect.objectContaining({
                order: [
                    [
                        { model: Location, as: "destination" },
                        "name",
                        "DESC"
                    ],
                    ["id", "DESC"]
                ]
            })
        );
    });



    // ---------------------- PAGINACIÓN -------------------- //

    it("debe aplicar correctamente la paginación de la primera página", async () => {

        await findMyTrips(carrierId, defaultFilters);

        expect(findAndCountAllMock).toHaveBeenCalledWith(
            expect.objectContaining({
                limit: 20,
                offset: 0
            })
        );
    });


    it("debe calcular correctamente el desplazamiento de otras páginas", async () => {

        await findMyTrips(carrierId, {
            ...defaultFilters,
            page: 3,
            limit: 10
        });

        // Comprobar que se omiten los primeros 20 resultados
        expect(findAndCountAllMock).toHaveBeenCalledWith(
            expect.objectContaining({
                limit: 10,
                offset: 20
            })
        );
    });



    // ---------------------- RESULTADOS -------------------- //

    it("debe devolver los viajes encontrados y el total de resultados", async () => {

        // Simular el resultado devuelto por Sequelize
        const result = {
            rows: [
                { id: 21, carrier_id: carrierId },
                { id: 22, carrier_id: carrierId }
            ],
            count: 35
        };

        findAndCountAllMock.mockResolvedValue(result);

        // Ejecutar el repositorio
        const response = await findMyTrips(
            carrierId,
            defaultFilters
        );

        // Comprobar que se conservan los resultados y el total
        expect(response).toEqual(result);
    });


    it("debe devolver un array vacío cuando no existen resultados", async () => {

        const response = await findMyTrips(
            carrierId,
            defaultFilters
        );

        expect(response).toEqual({
            rows: [],
            count: 0
        });
    });



    // ---------------------- GESTIÓN DE ERRORES -------------------- //

    it("debe propagar los errores producidos durante la consulta", async () => {

        // Simular un error inesperado de la base de datos
        const error = new Error("Error de conexión");

        findAndCountAllMock.mockRejectedValue(error);

        // Comprobar que el repositorio no oculta el error
        await expect(
            findMyTrips(carrierId, defaultFilters)
        ).rejects.toThrow("Error de conexión");
    });

});