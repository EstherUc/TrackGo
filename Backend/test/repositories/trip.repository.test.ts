import { describe, it, expect, vi, beforeEach } from "vitest";
import { Op } from "sequelize";
import type { Transaction } from "sequelize";

import { Location } from "../../src/models/models.ts";
import type { Trip } from "../../src/models/models.ts";

import {
    findMyTrips,
    findTripByIdForUpdate,
    updateTrip,
    updateTripStatus
} from "../../src/repositories/trip.repository.ts";

import type {
    MyTripsFilters,
    UpdateTripData
} from "../../src/types/trip.types.ts";



// ---------------------- MOCKS -------------------- //

// Simular los métodos de Sequelize utilizados por el repositorio
const {
    findAndCountAllMock,
    findByPkMock,
    updateMock
} = vi.hoisted(() => ({
    findAndCountAllMock: vi.fn(),
    findByPkMock: vi.fn(),
    updateMock: vi.fn()
}));


// Simular los modelos para no consultar la base de datos real
vi.mock("../../src/models/models.ts", () => ({

    Trip: {
        findAndCountAll: findAndCountAllMock,
        findByPk: findByPkMock,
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


// ---------------------- TESTS DE EDICIÓN DE VIAJES -------------------- //

describe("Repositorio de viajes - Edición de viajes", () => {

    // Identificador del viaje que queremos editar
    const tripId = 21;

    // Simular una transacción de Sequelize
    const transaction = {
        LOCK: {
            UPDATE: "UPDATE"
        }
    } as unknown as Transaction;


    // Simular una instancia del modelo Trip
    const trip = {
        id: tripId,
        carrier_id: carrierId,
        status: "published",
        capacity_l: 2500,
        capacity_g: 1200000,
        update: updateMock
    } as unknown as Trip;


    beforeEach(() => {

        // Reiniciar los mocks antes de cada test
        vi.resetAllMocks();

        // Simular que el viaje existe
        findByPkMock.mockResolvedValue(trip);

        // Simular una actualización correcta
        updateMock.mockResolvedValue(trip);
    });



    // ---------------------- CONSULTA Y BLOQUEO DEL VIAJE -------------------- //

    it("debe consultar el viaje por su identificador utilizando un bloqueo de fila", async () => {

        // Buscar el viaje dentro de una transacción
        await findTripByIdForUpdate(tripId, transaction);

        // Comprobar que se realiza una única consulta
        expect(findByPkMock).toHaveBeenCalledTimes(1);

        // Comprobar que se utiliza la transacción y el bloqueo de actualización
        expect(findByPkMock).toHaveBeenCalledWith(
            tripId,
            {
                transaction,
                lock: transaction.LOCK.UPDATE
            }
        );
    });


    it("debe devolver el viaje encontrado", async () => {

        // Recuperar el viaje
        const response = await findTripByIdForUpdate(
            tripId,
            transaction
        );

        // Comprobar que devuelve la instancia recuperada
        expect(response).toBe(trip);
    });


    it("debe devolver null cuando el viaje no existe", async () => {

        // Simular que no existe el viaje solicitado
        findByPkMock.mockResolvedValue(null);

        // Buscar el viaje
        const response = await findTripByIdForUpdate(
            tripId,
            transaction
        );

        // Comprobar que no se ha encontrado ningún viaje
        expect(response).toBeNull();
    });



    // ---------------------- ACTUALIZACIÓN DEL VIAJE -------------------- //

    it("debe actualizar el viaje utilizando la transacción recibida", async () => {

        // Preparar los datos que queremos modificar
        const data: UpdateTripData = {
            capacity_l: 3500,
            capacity_g: 1500000
        };

        // Actualizar el viaje
        await updateTrip(trip, data, transaction);

        // Comprobar que se realiza una única actualización
        expect(updateMock).toHaveBeenCalledTimes(1);

        // Comprobar los datos y la transacción utilizados
        expect(updateMock).toHaveBeenCalledWith(
            data,
            { transaction }
        );
    });


    it("debe permitir una actualización parcial del viaje", async () => {

        // Preparar únicamente el campo que queremos actualizar
        const data: UpdateTripData = {
            pickup_point: "Nuevo punto de recogida"
        };

        await updateTrip(trip, data, transaction);

        // Comprobar que solo se envía el campo proporcionado
        expect(updateMock).toHaveBeenCalledWith(
            {
                pickup_point: "Nuevo punto de recogida"
            },
            { transaction }
        );
    });


    it("debe devolver el viaje actualizado", async () => {

        // Simular el resultado devuelto por Sequelize
        const updatedTrip = {
            ...trip,
            capacity_l: 3500
        };

        updateMock.mockResolvedValue(updatedTrip);

        // Actualizar el viaje
        const response = await updateTrip(
            trip,
            { capacity_l: 3500 },
            transaction
        );

        // Comprobar que devuelve el resultado de la actualización
        expect(response).toBe(updatedTrip);
    });



    // ---------------------- GESTIÓN DE ERRORES -------------------- //

    it("debe propagar los errores producidos al consultar el viaje", async () => {

        // Simular un error inesperado de la base de datos
        const error = new Error("Error al consultar el viaje");

        findByPkMock.mockRejectedValue(error);

        // Comprobar que el repositorio no oculta el error
        await expect(
            findTripByIdForUpdate(tripId, transaction)
        ).rejects.toBe(error);
    });


    it("debe propagar los errores producidos al actualizar el viaje", async () => {

        // Simular un error durante la actualización
        const error = new Error("Error al actualizar el viaje");

        updateMock.mockRejectedValue(error);

        // Comprobar que el repositorio no oculta el error
        await expect(
            updateTrip(
                trip,
                { capacity_l: 3500 },
                transaction
            )
        ).rejects.toBe(error);
    });

});


// ---------------------- CAMBIOS DE ESTADO DEL VIAJE -------------------- //

describe("Repositorio de viajes - Cambios de estado", () => {

    // Simular una transacción de Sequelize
    const transaction = {} as Transaction;

    // Simular una instancia del modelo Trip
    const trip = {
        id: 21,
        carrier_id: carrierId,
        status: "published",
        update: updateMock
    } as unknown as Trip;


    beforeEach(() => {

        // Reiniciar los mocks antes de cada test
        vi.resetAllMocks();

        // Simular una actualización correcta
        updateMock.mockResolvedValue(trip);
    });


    // ---------------------- ACTUALIZACIÓN DEL ESTADO -------------------- //

    it.each([
        "in_transit",
        "completed"
    ] as const)(
        "debe actualizar el estado del viaje a %s utilizando la transacción recibida",
        async (status) => {

            // Actualizar el estado del viaje
            await updateTripStatus(trip, status, transaction);

            // Comprobar que se realiza una única actualización
            expect(updateMock).toHaveBeenCalledTimes(1);

            // Comprobar que solo se modifica el estado
            // y que se utiliza la misma transacción
            expect(updateMock).toHaveBeenCalledWith(
                { status },
                { transaction }
            );
        }
    );

    it("debe actualizar el estado y el motivo de cancelación utilizando la misma transacción", async () => {

        const cancelDescription = "Avería en el vehículo";

        // Cancelar el viaje indicando el motivo
        await updateTripStatus(
            trip,
            "cancelled",
            transaction,
            cancelDescription
        );

        // Comprobar que se realiza una única actualización
        expect(updateMock).toHaveBeenCalledTimes(1);

        // Comprobar que ambos campos se guardan en la misma transacción
        expect(updateMock).toHaveBeenCalledWith(
            {
                status: "cancelled",
                cancel_description: cancelDescription
            },
            { transaction }
        );
    });


    it("debe devolver el viaje con el estado y el motivo de cancelación actualizados", async () => {

        const cancelDescription = "Avería en el vehículo";

        // Simular el resultado devuelto por Sequelize
        const updatedTrip = {
            ...trip,
            status: "cancelled",
            cancel_description: cancelDescription
        };

        updateMock.mockResolvedValue(updatedTrip);

        // Actualizar el estado y el motivo del viaje
        const response = await updateTripStatus(
            trip,
            "cancelled",
            transaction,
            cancelDescription
        );

        // Comprobar que devuelve la instancia actualizada
        expect(response).toBe(updatedTrip);
    });


    // ---------------------- GESTIÓN DE ERRORES -------------------- //

    it("debe propagar los errores producidos al actualizar el estado y el motivo de cancelación", async () => {
        
        const error = new Error(
            "Error al actualizar el estado del viaje"
        );
    
        updateMock.mockRejectedValue(error);
    
        // Comprobar que el repositorio no oculta el error
        await expect(
            updateTripStatus(
                trip,
                "cancelled",
                transaction,
                "Avería en el vehículo"
            )
        ).rejects.toBe(error);
    });

});