import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import {
    publishTrip,
    getMyTrips,
    updateTrip,
    cancelTrip,
    startTrip,
    completeTrip
} from "../../src/services/trip.service.ts";

import {
    hasBookingsByTripId,
    getCommittedCapacityByTripId,
    getPendingBookingsByTripId,
    hasConfirmedBookingsByTripId,
    rejectBookingsByTripId,
    startTripBookings,
    completeTripBookings
} from "../../src/services/booking.service.ts";

import {
    createTrip,
    findTripPublisherById,
    findMyTrips,
    findTripByIdForUpdate,
    updateTrip as updateTripInRepository,
    updateTripStatus
} from "../../src/repositories/trip.repository.ts";

import type {
    CreateTripBody,
    CreateTripData,
    MyTripsFilters,
    UpdateTripBody,
    UpdateTripData
} from "../../src/types/trip.types.ts";

import { User, Trip } from "../../src/models/models.ts";

import type {
    UserRole,
    VerificationStatus
} from "../../src/models/user.model.ts";

import type { Transaction } from "sequelize";
import connection from "../../src/config/db.ts";




// ---------------------- MOCKS -------------------- //

// Simular las funciones del repositorio para no realizar consultas a la base de datos
vi.mock("../../src/repositories/trip.repository.ts", () => ({
    createTrip: vi.fn(),
    findTripPublisherById: vi.fn(),
    findMyTrips: vi.fn(),
    findTripByIdForUpdate: vi.fn(),
    updateTrip: vi.fn(),
    updateTripStatus: vi.fn()
}));

// Simular las funciones internas del servicio de reservas
vi.mock("../../src/services/booking.service.ts", () => ({
    hasBookingsByTripId: vi.fn(),
    getCommittedCapacityByTripId: vi.fn(),
    getPendingBookingsByTripId: vi.fn(),
    hasConfirmedBookingsByTripId: vi.fn(),
    rejectBookingsByTripId: vi.fn(),
    startTripBookings: vi.fn(),
    completeTripBookings: vi.fn()
}));





// ---------------------- DATOS DE PRUEBA -------------------- //

// Identificador del transportista
const carrierId = 2;

// Obtener la fecha y hora actuales
const now = Date.now();

// Crear los datos válidos para publicar un viaje
const validTripBody: CreateTripBody = {
    origin_id: 1057,
    destination_id: 4455,
    pickup_point: "Almacén de Bilbao",
    delivery_point: "Almacén de Madrid",
    departure_at: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
    arrival_at: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
    capacity_l: 2500,
    capacity_g: 1200000,
    price_per_m3_cents: 3500,
    min_price_cents: 1500
};


// Datos que debe recibir el repositorio para crear el viaje
const expectedTripData: CreateTripData = {
    ...validTripBody,
    carrier_id: carrierId,
    departure_at: new Date(validTripBody.departure_at),
    arrival_at: new Date(validTripBody.arrival_at)
};


// Simular el viaje devuelto por el repositorio después de crearlo
const createdTrip = Trip.build({
    ...expectedTripData,
    id: 100,
    status: "published",
    created_at: new Date(),
    updated_at: new Date()
});


// ---------------------- FUNCIONES AUXILIARES -------------------- //

// Construir un usuario de prueba sin guardarlo en la base de datos
function createTestUser(
    role: UserRole,
    verificationStatus: VerificationStatus | null
) {

    return User.build({
        id: carrierId,
        name: "Usuario de prueba",
        company_name: "Empresa de prueba",
        email: "usuario@example.com",
        password_hash: "hash-de-prueba",
        role: role,
        verification_status: verificationStatus,
        verified_by: verificationStatus === "verified" ? 1 : null,
        created_at: new Date()
    });
}



// ---------------------- TESTS DEL SERVICIO -------------------- //

describe("Servicio de publicación de viajes", () => {

    beforeEach(() => {

        // Reiniciar los mocks antes de cada test
        vi.resetAllMocks();
    });


    it("debe devolver un error 401 si el usuario no existe", async () => {

        // Simular que el repositorio no encuentra al usuario
        vi.mocked(findTripPublisherById).mockResolvedValue(null);

        // Comprobar que el servicio lanza el error correspondiente
        await expect(
            publishTrip(validTripBody, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 401
        });

        // Comprobar que se ha consultado al transportista
        expect(findTripPublisherById).toHaveBeenCalledTimes(1);

        // Comprobar que no se ha intentado crear el viaje
        expect(createTrip).not.toHaveBeenCalled();
    });



    // ---------------------- PERMISOS DEL USUARIO -------------------- //

    it.each(["client", "admin"] as const)(
        "debe devolver 403 si el usuario tiene el rol %s",
        async (role) => {

            // Construir un usuario con un rol no permitido
            const user = createTestUser(role, null);

            // Simular que el repositorio encuentra al usuario
            vi.mocked(findTripPublisherById).mockResolvedValue(user);

            // Comprobar que el usuario no tiene permisos para publicar
            await expect(
                publishTrip(validTripBody, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 403
            });

            // Comprobar que no se ha intentado crear el viaje
            expect(createTrip).not.toHaveBeenCalled();
        }
    );


    // ---------------------- VERIFICACIÓN DEL TRANSPORTISTA -------------------- //

    it.each(["pending", "rejected"] as const)(
        "debe devolver 403 si el transportista tiene la verificación %s",
        async (verificationStatus) => {

            // Construir un transportista que no está verificado
            const carrier = createTestUser("carrier", verificationStatus);

            // Simular que el repositorio encuentra al transportista
            vi.mocked(findTripPublisherById).mockResolvedValue(carrier);

            // Comprobar que no puede publicar un viaje
            await expect(
                publishTrip(validTripBody, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 403
            });

            // Comprobar que no se ha intentado crear el viaje
            expect(createTrip).not.toHaveBeenCalled();
        }
    );


    // ---------------------- VALIDACIÓN DE FECHAS -------------------- //

    describe("Validación de las fechas del viaje", () => {

        beforeEach(() => {

            // Simular un transportista con permisos para publicar viajes
            const carrier = createTestUser("carrier", "verified");

            vi.mocked(findTripPublisherById).mockResolvedValue(carrier);
        });


        it.each(["departure_at", "arrival_at"] as const)(
            "debe devolver 400 si la fecha %s no es válida",
            async (field) => {
            
                // Copiar los datos válidos y modificar únicamente la fecha que queremos probar
                const invalidTripBody: CreateTripBody = {
                    ...validTripBody,
                    [field]: "fecha-invalida"
                };
            
                // Comprobar que el servicio rechaza los datos
                await expect(
                    publishTrip(invalidTripBody, carrierId)
                ).rejects.toMatchObject({
                    name: "HttpError",
                    status: 400
                });
            
                // Comprobar que no se ha intentado crear el viaje
                expect(createTrip).not.toHaveBeenCalled();
            }
        );


        it("debe devolver 400 si la salida está en el pasado", async () => {

            // Preparar una fecha de salida correspondiente al día anterior
            const pastDepartureAt = new Date(
                Date.now() - 24 * 60 * 60 * 1000
            ).toISOString();
        
            // Copiar los datos válidos y sustituir la fecha de salida
            const invalidTripBody: CreateTripBody = {
                ...validTripBody,
                departure_at: pastDepartureAt
            };
        
            // Comprobar que no se permite publicar un viaje con salida en el pasado
            await expect(
                publishTrip(invalidTripBody, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 400
            });
        
            // Comprobar que no se ha intentado crear el viaje
            expect(createTrip).not.toHaveBeenCalled();
        });


        it("debe devolver 400 si la llegada es anterior a la salida", async () => {

            // Convertir la fecha de salida en un objeto Date
            const departureAt = new Date(validTripBody.departure_at);

            // Crear una fecha de llegada una hora antes de la salida
            const invalidArrivalAt = new Date(
                departureAt.getTime() - 60 * 60 * 1000
            ).toISOString();
        
            // Sustituir únicamente la fecha de llegada
            const invalidTripBody: CreateTripBody = {
                ...validTripBody,
                arrival_at: invalidArrivalAt
            };
        
            // Comprobar que el servicio rechaza el orden incorrecto de las fechas
            await expect(
                publishTrip(invalidTripBody, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 400
            });
        
            // Comprobar que no se ha intentado crear el viaje
            expect(createTrip).not.toHaveBeenCalled();
        });


        it("debe devolver 400 si la llegada es igual a la salida", async () => {

            // Establecer la misma fecha de salida y llegada
            const invalidTripBody: CreateTripBody = {
                ...validTripBody,
                arrival_at: validTripBody.departure_at
            };
        
            // Comprobar que no se permite un viaje sin duración
            await expect(
                publishTrip(invalidTripBody, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 400
            });
        
            // Comprobar que no se ha intentado crear el viaje
            expect(createTrip).not.toHaveBeenCalled();
        });


    });


    // ---------------------- PUBLICACIÓN CORRECTA -------------------- //

    it("debe publicar un viaje cuando los datos son válidos", async () => {

        // Construir un transportista verificado
        const carrier = createTestUser("carrier", "verified");

        // Simular que el repositorio encuentra al transportista
        vi.mocked(findTripPublisherById).mockResolvedValue(carrier);

        // Simular que el repositorio crea correctamente el viaje
        vi.mocked(createTrip).mockResolvedValue(createdTrip);

        // Ejecutar el servicio de publicación
        const result = await publishTrip(validTripBody, carrierId);

        // Comprobar que se ha llamado una sola vez al repositorio
        expect(createTrip).toHaveBeenCalledTimes(1);

        // Comprobar que el repositorio recibe los datos correctamente preparados
        expect(createTrip).toHaveBeenCalledWith(
            expectedTripData,
            undefined
        );

        // Comprobar que el servicio devuelve el viaje creado
        expect(result).toBe(createdTrip);
    });


    it("debe transmitir la transacción al repositorio", async () => {

        // Simular un objeto de transacción
        const transaction = {} as Transaction;
        
        // Construir un transportista verificado
        const carrier = createTestUser("carrier", "verified");
        
        // Simular las respuestas del repositorio
        vi.mocked(findTripPublisherById).mockResolvedValue(carrier);
        vi.mocked(createTrip).mockResolvedValue(createdTrip);
        
        // Publicar el viaje proporcionando una transacción
        const result = await publishTrip(
            validTripBody,
            carrierId,
            transaction
        );
    
        // Comprobar que la consulta del usuario recibe la transacción
        expect(findTripPublisherById).toHaveBeenCalledWith(
            carrierId,
            transaction
        );
    
        // Comprobar que la creación del viaje recibe la misma transacción
        expect(createTrip).toHaveBeenCalledWith(
            expectedTripData,
            transaction
        );
    
        // Comprobar que se devuelve el viaje creado
        expect(result).toBe(createdTrip);
    });
    

});


// ---------------------- TESTS DEL SERVICIO DE MIS VIAJES -------------------- //

describe("Servicio de consulta de mis viajes", () => {

    // Filtros predeterminados que debe recibir el repositorio
    const defaultFilters: MyTripsFilters = {
        page: 1,
        limit: 20,
        sort_by: "departure_at",
        sort_order: "desc"
    };


    beforeEach(() => {

        // Reiniciar los mocks antes de cada test
        vi.resetAllMocks();

        // Simular un transportista autorizado para consultar sus viajes
        const carrier = createTestUser("carrier", "verified");

        vi.mocked(findTripPublisherById).mockResolvedValue(carrier);

        // Simular una consulta sin resultados
        vi.mocked(findMyTrips).mockResolvedValue({
            rows: [],
            count: 0
        });
    });



    // ---------------------- PERMISOS DEL USUARIO -------------------- //

    it("debe devolver 401 si el usuario no existe", async () => {

        // Simular que el usuario no existe
        vi.mocked(findTripPublisherById).mockResolvedValue(null);

        await expect(
            getMyTrips(carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 401
        });

        // Comprobar que no se han consultado los viajes
        expect(findMyTrips).not.toHaveBeenCalled();
    });


    it.each(["client", "admin"] as const)(
        "debe devolver 403 si el usuario tiene el rol %s",
        async (role) => {

            const user = createTestUser(role, null);

            vi.mocked(findTripPublisherById).mockResolvedValue(user);

            // Comprobar que el usuario no tiene permisos
            await expect(
                getMyTrips(carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 403
            });

            expect(findMyTrips).not.toHaveBeenCalled();
        }
    );



    // ---------------------- VERIFICACIÓN DEL TRANSPORTISTA -------------------- //

    it.each(["verified", "pending", "rejected"] as const)(
        "debe permitir consultar los viajes con verificación %s",
        async (verificationStatus) => {

            // Construir un transportista con el estado indicado
            const carrier = createTestUser(
                "carrier",
                verificationStatus
            );

            vi.mocked(findTripPublisherById).mockResolvedValue(carrier);

            // Consultar los viajes independientemente de su verificación
            await getMyTrips(carrierId);

            // Comprobar que se consulta el repositorio
            expect(findMyTrips).toHaveBeenCalledTimes(1);

            expect(findMyTrips).toHaveBeenCalledWith(
                carrierId,
                defaultFilters
            );
        }
    );



    // ---------------------- VALIDACIÓN DE LOS FILTROS -------------------- //

    it("debe devolver 400 si la fecha inicial es posterior a la final", async () => {

        await expect(
            getMyTrips(carrierId, {
                departure_from: new Date("2027-01-31T00:00:00.000Z"),
                departure_to: new Date("2027-01-01T00:00:00.000Z")
            })
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 400
        });

        // Comprobar que no se realiza la consulta
        expect(findMyTrips).not.toHaveBeenCalled();
    });


    it("debe permitir que las fechas inicial y final sean iguales", async () => {

        const departureAt = new Date("2027-01-15T10:00:00.000Z");

        await getMyTrips(carrierId, {
            departure_from: departureAt,
            departure_to: departureAt
        });

        expect(findMyTrips).toHaveBeenCalledWith(
            carrierId,
            {
                ...defaultFilters,
                departure_from: departureAt,
                departure_to: departureAt
            }
        );
    });


    it.each(["completed", "cancelled", "in_transit"] as const)(
        "debe devolver 400 si se solicitan viajes futuros con estado %s",
        async (status) => {

            await expect(
                getMyTrips(carrierId, {
                    upcoming: true,
                    status
                })
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 400
            });

            expect(findMyTrips).not.toHaveBeenCalled();
        }
    );


    it("debe permitir consultar viajes futuros en estado published", async () => {

        await getMyTrips(carrierId, {
            upcoming: true,
            status: "published"
        });

        expect(findMyTrips).toHaveBeenCalledWith(
            carrierId,
            {
                ...defaultFilters,
                upcoming: true,
                status: "published"
            }
        );
    });



    // ---------------------- VALORES PREDETERMINADOS -------------------- //

    it("debe aplicar los valores predeterminados si no se reciben filtros", async () => {

        await getMyTrips(carrierId);

        // Comprobar que se consulta al usuario correcto
        expect(findTripPublisherById).toHaveBeenCalledWith(carrierId);

        // Comprobar que el repositorio recibe los valores predeterminados
        expect(findMyTrips).toHaveBeenCalledWith(
            carrierId,
            defaultFilters
        );
    });


    it("debe conservar los filtros y opciones proporcionados", async () => {

        const filters: MyTripsFilters = {
            status: "completed",
            origin_id: 1057,
            destination_id: 4455,
            page: 2,
            limit: 10,
            sort_by: "destination",
            sort_order: "asc"
        };

        await getMyTrips(carrierId, filters);

        expect(findMyTrips).toHaveBeenCalledWith(
            carrierId,
            filters
        );
    });


    it("debe completar únicamente los filtros que no se proporcionan", async () => {

        await getMyTrips(carrierId, {
            status: "completed",
            page: 3
        });

        expect(findMyTrips).toHaveBeenCalledWith(
            carrierId,
            {
                ...defaultFilters,
                status: "completed",
                page: 3
            }
        );
    });



    // ---------------------- RESPUESTA PAGINADA -------------------- //

    it("debe devolver los viajes y la información de paginación", async () => {

        // Simular los resultados obtenidos del repositorio
        vi.mocked(findMyTrips).mockResolvedValue({
            rows: [createdTrip],
            count: 65
        });

        const result = await getMyTrips(carrierId);

        // Comprobar la estructura de la respuesta
        expect(result).toEqual({
            data: [createdTrip],
            pagination: {
                page: 1,
                limit: 20,
                total: 65,
                total_pages: 4
            }
        });
    });


    it("debe calcular las páginas utilizando el límite solicitado", async () => {

        vi.mocked(findMyTrips).mockResolvedValue({
            rows: [createdTrip],
            count: 25
        });

        const result = await getMyTrips(carrierId, {
            page: 3,
            limit: 10
        });

        expect(result).toEqual({
            data: [createdTrip],
            pagination: {
                page: 3,
                limit: 10,
                total: 25,
                total_pages: 3
            }
        });
    });


    it("debe devolver un array vacío si no existen viajes", async () => {

        const result = await getMyTrips(carrierId);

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


    it("debe devolver un array vacío si la página supera el total de páginas", async () => {

        // Simular que existen viajes, pero no en la página solicitada
        vi.mocked(findMyTrips).mockResolvedValue({
            rows: [],
            count: 25
        });

        const result = await getMyTrips(carrierId, {
            page: 10,
            limit: 20
        });

        expect(result).toEqual({
            data: [],
            pagination: {
                page: 10,
                limit: 20,
                total: 25,
                total_pages: 2
            }
        });
    });



    // ---------------------- GESTIÓN DE ERRORES -------------------- //

    it("debe propagar los errores producidos por el repositorio", async () => {

        // Simular un error inesperado durante la consulta
        vi.mocked(findMyTrips).mockRejectedValue(
            new Error("Error de conexión")
        );

        await expect(
            getMyTrips(carrierId)
        ).rejects.toThrow("Error de conexión");
    });

});



// ---------------------- EDICIÓN DE VIAJES -------------------- //

describe("Servicio de edición de viajes", () => {

    const tripId = 100;

    // Simular una transacción de Sequelize
    const transaction = {} as Transaction;

    let trip: Trip;

    // Simular la ejecución de una transacción gestionada
    async function executeTransaction<T>(
        callback: (transaction: Transaction) => PromiseLike<T>
    ): Promise<T> {

        return await callback(transaction);
    }


    beforeEach(() => {

        vi.resetAllMocks();

        // Simular la transacción sin realizar una conexión a la BD
        vi.spyOn(connection, "transaction")
            .mockImplementation(
                executeTransaction as typeof connection.transaction
            );

        // Crear una instancia independiente del viaje para cada test
        trip = Trip.build({
            ...expectedTripData,
            id: tripId,
            status: "published",
            created_at: new Date(),
            updated_at: new Date()
        });

        // Simular un transportista verificado
        vi.mocked(findTripPublisherById)
            .mockResolvedValue(
                createTestUser("carrier", "verified")
            );

        // Simular la recuperación del viaje
        vi.mocked(findTripByIdForUpdate)
            .mockResolvedValue(trip);

        // Simular un viaje sin solicitudes de reserva
        vi.mocked(hasBookingsByTripId)
            .mockResolvedValue(false);

        // Simular que no existen reservas confirmadas
        vi.mocked(hasConfirmedBookingsByTripId)
            .mockResolvedValue(false);

        // Simular que no existe capacidad comprometida
        vi.mocked(getCommittedCapacityByTripId)
            .mockResolvedValue({
                volume_l: 0,
                weight_g: 0
            });
        
        // Simular que no existen solicitudes pendientes
        vi.mocked(getPendingBookingsByTripId)
            .mockResolvedValue([]);
        
        // Simular que no se ha rechazado ninguna reserva
        vi.mocked(rejectBookingsByTripId)
            .mockResolvedValue(0);
        
        // Simular la devolución del viaje actualizado sin acceder a la BD
        vi.mocked(updateTripInRepository)
            .mockImplementation(async (currentTrip, data) => {
            
                return Trip.build({
                    ...currentTrip.get({ plain: true }),
                    ...data
                });
            });
    });


    afterEach(() => {

        // Restaurar el método original de Sequelize
        vi.restoreAllMocks();
    });



    // ---------------------- PERMISOS -------------------- //

    it("debe devolver 401 si el usuario no existe", async () => {

        vi.mocked(findTripPublisherById)
            .mockResolvedValue(null);

        await expect(
            updateTrip(tripId, { capacity_l: 3000 }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 401
        });

        expect(findTripByIdForUpdate).not.toHaveBeenCalled();
        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it.each(["client", "admin"] as const)(
        "debe devolver 403 si el usuario tiene el rol %s",
        async (role) => {

            vi.mocked(findTripPublisherById)
                .mockResolvedValue(createTestUser(role, null));

            await expect(
                updateTrip(tripId, { capacity_l: 3000 }, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 403
            });

            expect(findTripByIdForUpdate).not.toHaveBeenCalled();
            expect(updateTripInRepository).not.toHaveBeenCalled();
        }
    );


    it.each(["pending", "rejected"] as const)(
        "debe devolver 403 si la verificación está en estado %s",
        async (verificationStatus) => {

            vi.mocked(findTripPublisherById)
                .mockResolvedValue(
                    createTestUser("carrier", verificationStatus)
                );

            await expect(
                updateTrip(tripId, { capacity_l: 3000 }, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 403
            });

            expect(updateTripInRepository).not.toHaveBeenCalled();
        }
    );



    // ---------------------- ESTADO DEL VIAJE -------------------- //

    it("debe devolver 404 si el viaje no existe", async () => {

        vi.mocked(findTripByIdForUpdate)
            .mockResolvedValue(null);

        await expect(
            updateTrip(tripId, { capacity_l: 3000 }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 404
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe impedir editar un viaje de otro transportista", async () => {

        trip.carrier_id = 99;

        await expect(
            updateTrip(tripId, { capacity_l: 3000 }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 403
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it.each(["in_transit", "completed", "cancelled"] as const)(
        "debe impedir editar un viaje en estado %s",
        async (status) => {

            trip.status = status;

            await expect(
                updateTrip(tripId, { capacity_l: 3000 }, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 409
            });

            expect(updateTripInRepository).not.toHaveBeenCalled();
        }
    );


    it("debe impedir editar un viaje cuya salida ya ha pasado", async () => {

        trip.departure_at = new Date(Date.now() - 60000);

        await expect(
            updateTrip(tripId, { capacity_l: 3000 }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 409
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });



    // ---------------------- VALIDACIÓN DE LOS CAMBIOS -------------------- //

    it("debe impedir que el origen coincida con el destino actual", async () => {

        await expect(
            updateTrip(tripId, {
                origin_id: trip.destination_id
            }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 400
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe impedir que el destino coincida con el origen actual", async () => {

        await expect(
            updateTrip(tripId, {
                destination_id: trip.origin_id
            }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 400
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it.each([
        { departure_at: "fecha-invalida" },
        { arrival_at: "fecha-invalida" }
    ])("debe impedir introducir una fecha inválida: %j", async (body) => {

        await expect(
            updateTrip(tripId, body, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 400
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe impedir modificar la salida a una fecha pasada", async () => {

        await expect(
            updateTrip(tripId, {
                departure_at: new Date(Date.now() - 60000).toISOString()
            }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 400
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe impedir que la salida sea igual a la llegada actual", async () => {

        await expect(
            updateTrip(tripId, {
                departure_at: trip.arrival_at.toISOString()
            }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 400
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe impedir que la llegada sea anterior a la salida actual", async () => {

        await expect(
            updateTrip(tripId, {
                arrival_at: new Date(
                    trip.departure_at.getTime() - 60000
                ).toISOString()
            }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 400
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });



    // ---------------------- EDICIÓN SIN CAMBIOS -------------------- //

    it("debe devolver el viaje sin actualizarlo si los datos son iguales", async () => {

        const result = await updateTrip(
            tripId,
            validTripBody,
            carrierId
        );

        expect(result).toEqual({
            data: trip,
            warnings: []
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe ignorar los espacios adicionales en los puntos de recogida y entrega", async () => {

        const result = await updateTrip(tripId, {
            pickup_point: `  ${trip.pickup_point}  `,
            delivery_point: `  ${trip.delivery_point}  `
        }, carrierId);

        expect(result).toEqual({
            data: trip,
            warnings: []
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe reconocer fechas equivalentes con formatos diferentes", async () => {

        const result = await updateTrip(tripId, {
            departure_at: trip.departure_at.toISOString()
                .replace("Z", "+00:00")
        }, carrierId);

        expect(result).toEqual({
            data: trip,
            warnings: []
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });



    // ---------------------- AUMENTO DE CAPACIDAD -------------------- //

    it.each([
        { capacity_l: 3000 },
        { capacity_g: 1500000 },
        { capacity_l: 3000, capacity_g: 1500000 }
    ])("debe permitir aumentar la capacidad: %j", async (body) => {

        // Simular el viaje actualizado por el repositorio
        const updatedTrip = Trip.build({
            ...expectedTripData,
            ...body,
            id: tripId,
            status: "published",
            created_at: new Date(),
            updated_at: new Date()
        });

        vi.mocked(updateTripInRepository)
            .mockResolvedValue(updatedTrip);

        const result = await updateTrip(tripId, body, carrierId);

        expect(result).toEqual({
            data: updatedTrip,
            warnings: []
        });

        // Comprobar que todas las operaciones utilizan la misma transacción
        expect(connection.transaction).toHaveBeenCalledTimes(1);

        expect(findTripPublisherById).toHaveBeenCalledWith(
            carrierId,
            transaction
        );

        expect(findTripByIdForUpdate).toHaveBeenCalledWith(
            tripId,
            transaction
        );

        expect(updateTripInRepository).toHaveBeenCalledWith(
            trip,
            body,
            transaction
        );
    });


    it("debe enviar al repositorio únicamente los campos modificados", async () => {

        vi.mocked(updateTripInRepository)
            .mockResolvedValue(trip);

        await updateTrip(tripId, {
            ...validTripBody,
            capacity_l: 3000
        }, carrierId);

        expect(updateTripInRepository).toHaveBeenCalledWith(
            trip,
            { capacity_l: 3000 },
            transaction
        );
    });


    // ---------------------- MODIFICACIÓN DE MUNICIPIOS Y TARIFAS -------------------- //

    // Cambios permitidos únicamente antes de recibir solicitudes
    const protectedChanges: UpdateTripBody[] = [
        { origin_id: 1111 },
        { destination_id: 2222 },
        { price_per_m3_cents: 4000 },
        { min_price_cents: 0 }
    ];


    it.each(protectedChanges)(
        "debe permitir el cambio si no existen solicitudes: %j",
        async (body) => {

            const result = await updateTrip(tripId, body, carrierId);

            expect(result).toMatchObject({
                data: body,
                warnings: []
            });

            // Comprobar que se han consultado las reservas
            expect(hasBookingsByTripId).toHaveBeenCalledWith(
                tripId,
                transaction
            );

            // Comprobar que se ha actualizado el viaje
            expect(updateTripInRepository).toHaveBeenCalledWith(
                trip,
                body,
                transaction
            );

            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        }
    );


    it.each(protectedChanges)(
        "debe impedir el cambio si existe alguna solicitud: %j",
        async (body) => {

            // Simular que el viaje ha recibido alguna solicitud
            vi.mocked(hasBookingsByTripId)
                .mockResolvedValue(true);

            await expect(
                updateTrip(tripId, body, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 409
            });

            expect(hasBookingsByTripId).toHaveBeenCalledWith(
                tripId,
                transaction
            );

            // Comprobar que no se modifica el viaje ni sus reservas
            expect(updateTripInRepository).not.toHaveBeenCalled();
            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        }
    );


    it("debe consultar una sola vez si existen reservas al modificar municipios y tarifas", async () => {

        const body = {
            destination_id: 2222,
            price_per_m3_cents: 4000
        };

        await updateTrip(tripId, body, carrierId);

        expect(hasBookingsByTripId).toHaveBeenCalledTimes(1);

        expect(updateTripInRepository).toHaveBeenCalledWith(
            trip,
            body,
            transaction
        );
    });


    it("debe permitir enviar los municipios y tarifas actuales aunque existan reservas", async () => {

        vi.mocked(hasBookingsByTripId)
            .mockResolvedValue(true);

        const result = await updateTrip(tripId, {
            origin_id: trip.origin_id,
            destination_id: trip.destination_id,
            price_per_m3_cents: trip.price_per_m3_cents,
            min_price_cents: trip.min_price_cents
        }, carrierId);

        // Los datos enviados no representan cambios reales
        expect(result).toEqual({
            data: trip,
            warnings: []
        });

        expect(hasBookingsByTripId).not.toHaveBeenCalled();
        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    // ---------------------- MODIFICACIÓN DE CONDICIONES ESENCIALES -------------------- //

    // Datos recibidos y datos preparados para actualizar el viaje
    const essentialUpdates: {
        body: UpdateTripBody;
        data: UpdateTripData;
    }[] = [
        {
            body: { pickup_point: "Nuevo punto de recogida" },
            data: { pickup_point: "Nuevo punto de recogida" }
        },
        {
            body: { delivery_point: "Nuevo punto de entrega" },
            data: { delivery_point: "Nuevo punto de entrega" }
        },
        {
            body: {
                departure_at: new Date(
                    now + 25 * 60 * 60 * 1000
                ).toISOString()
            },
            data: {
                departure_at: new Date(
                    now + 25 * 60 * 60 * 1000
                )
            }
        },
        {
            body: {
                arrival_at: new Date(
                    now + 49 * 60 * 60 * 1000
                ).toISOString()
            },
            data: {
                arrival_at: new Date(
                    now + 49 * 60 * 60 * 1000
                )
            }
        }
    ];


    it.each(essentialUpdates)(
        "debe permitir el cambio si no hay confirmadas ni pendientes: %j",
        async ({ body, data }) => {

            const result = await updateTrip(tripId, body, carrierId);

            expect(result).toMatchObject({
                data,
                warnings: []
            });

            expect(hasConfirmedBookingsByTripId).toHaveBeenCalledWith(
                tripId,
                transaction
            );

            expect(getPendingBookingsByTripId).toHaveBeenCalledWith(
                tripId,
                transaction
            );

            expect(updateTripInRepository).toHaveBeenCalledWith(
                trip,
                data,
                transaction
            );

            // No hay solicitudes que rechazar
            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        }
    );


    it.each(essentialUpdates)(
        "debe impedir el cambio si existen reservas confirmadas: %j",
        async ({ body }) => {

            vi.mocked(hasConfirmedBookingsByTripId)
                .mockResolvedValue(true);

            await expect(
                updateTrip(tripId, body, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 409
            });

            expect(getPendingBookingsByTripId).not.toHaveBeenCalled();

            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
            expect(updateTripInRepository).not.toHaveBeenCalled();
        }
    );

    // ---------------------- CONFIRMACIÓN DEL RECHAZO DE SOLICITUDES -------------------- //

    // Solicitudes pendientes utilizadas en las pruebas
    const pendingBookings = [
        {
            id: 5,
            volume_l: 500,
            weight_g: 200000
        },
        {
            id: 6,
            volume_l: 750,
            weight_g: 300000
        }
    ];


    it.each(essentialUpdates)(
        "debe solicitar confirmación si existen reservas pendientes: %j",
        async ({ body }) => {

            vi.mocked(getPendingBookingsByTripId)
                .mockResolvedValue(pendingBookings);

            const result = await updateTrip(tripId, body, carrierId);

            // Comprobar que se solicita la confirmación del transportista
            expect(result).toEqual({
                requires_confirmation: true,
                code: "PENDING_BOOKINGS_WILL_BE_REJECTED",
                error: "Si modificas las condiciones del viaje, se rechazarán sus solicitudes pendientes. Debes confirmar la operación",
                booking_ids: [5, 6]
            });

            // No se debe modificar nada hasta recibir la confirmación
            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
            expect(updateTripInRepository).not.toHaveBeenCalled();
        }
    );


    it("debe rechazar las pendientes y actualizar el viaje cuando se confirma la operación", async () => {

        vi.mocked(getPendingBookingsByTripId)
            .mockResolvedValue(pendingBookings);

        vi.mocked(rejectBookingsByTripId)
            .mockResolvedValue(2);

        const result = await updateTrip(tripId, {
            pickup_point: "Nuevo almacén",
            confirm_pending_rejection_ids: [5, 6]
        }, carrierId);

        expect(result).toMatchObject({
            data: {
                pickup_point: "Nuevo almacén"
            },
            warnings: []
        });

        // Comprobar que solo se rechazan las solicitudes pendientes
        expect(rejectBookingsByTripId).toHaveBeenCalledWith(
            tripId,
            ["pending"],
            transaction
        );

        // Comprobar que los identificadores de confirmación no se guardan en el viaje
        expect(updateTripInRepository).toHaveBeenCalledWith(
            trip,
            { pickup_point: "Nuevo almacén" },
            transaction
        );

        // Ambas operaciones utilizan una única transacción
        expect(connection.transaction).toHaveBeenCalledTimes(1);
    });


    it.each([
        { ids: [5] },
        { ids: [999] }
    ])(
        "debe volver a solicitar confirmación si no se han aceptado todos los rechazos: $ids",
        async ({ ids }) => {

            vi.mocked(getPendingBookingsByTripId)
                .mockResolvedValue(pendingBookings);

            const result = await updateTrip(tripId, {
                pickup_point: "Nuevo almacén",
                confirm_pending_rejection_ids: ids
            }, carrierId);

            expect(result).toMatchObject({
                requires_confirmation: true,
                booking_ids: [5, 6]
            });

            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
            expect(updateTripInRepository).not.toHaveBeenCalled();
        }
    );


    it("debe volver a solicitar confirmación si aparece una nueva solicitud pendiente", async () => {

        // Simular las solicitudes existentes en la primera petición
        vi.mocked(getPendingBookingsByTripId)
            .mockResolvedValueOnce([
                {
                    id: 5,
                    volume_l: 500,
                    weight_g: 200000
                }
            ])
            // Simular que aparece una segunda solicitud antes de confirmar
            .mockResolvedValueOnce(pendingBookings);

        const firstResult = await updateTrip(tripId, {
            pickup_point: "Nuevo almacén"
        }, carrierId);

        expect(firstResult).toMatchObject({
            requires_confirmation: true,
            booking_ids: [5]
        });

        // Confirmar el rechazo únicamente de la solicitud inicial
        const secondResult = await updateTrip(tripId, {
            pickup_point: "Nuevo almacén",
            confirm_pending_rejection_ids: [5]
        }, carrierId);

        // El transportista debe aceptar también el rechazo de la nueva solicitud
        expect(secondResult).toMatchObject({
            requires_confirmation: true,
            booking_ids: [5, 6]
        });

        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe permitir confirmar si alguna de las solicitudes ha dejado de estar pendiente", async () => {

        // Simular que una de las solicitudes ya no está pendiente
        vi.mocked(getPendingBookingsByTripId)
            .mockResolvedValue([
                {
                    id: 5,
                    volume_l: 500,
                    weight_g: 200000
                }
            ]);

        const result = await updateTrip(tripId, {
            pickup_point: "Nuevo almacén",
            confirm_pending_rejection_ids: [5, 6]
        }, carrierId);

        expect(result).toMatchObject({
            warnings: []
        });

        expect(rejectBookingsByTripId).toHaveBeenCalledWith(
            tripId,
            ["pending"],
            transaction
        );

        expect(updateTripInRepository).toHaveBeenCalledTimes(1);
    });


    it("debe impedir la edición si una reserva ha sido confirmada antes de aceptar los rechazos", async () => {

        vi.mocked(hasConfirmedBookingsByTripId)
            .mockResolvedValue(true);

        await expect(
            updateTrip(tripId, {
                pickup_point: "Nuevo almacén",
                confirm_pending_rejection_ids: [5, 6]
            }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 409
        });

        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        expect(updateTripInRepository).not.toHaveBeenCalled();
    });

    // ---------------------- REDUCCIÓN DE CAPACIDAD -------------------- //

    it.each([
        { capacity_l: 1499 },
        { capacity_g: 799999 }
    ])(
        "debe impedir reducir la capacidad por debajo de lo comprometido: %j",
        async (body) => {

            vi.mocked(getCommittedCapacityByTripId)
                .mockResolvedValue({
                    volume_l: 1500,
                    weight_g: 800000
                });

            await expect(
                updateTrip(tripId, body, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 409
            });

            expect(getCommittedCapacityByTripId).toHaveBeenCalledWith(
                tripId,
                transaction
            );

            expect(updateTripInRepository).not.toHaveBeenCalled();
            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        }
    );


    it.each([
        { capacity_l: 2000 },
        { capacity_g: 1000000 },
        { capacity_l: 1500, capacity_g: 800000 },
        { capacity_l: 3000, capacity_g: 1000000 }
    ])(
        "debe permitir reducir la capacidad respetando lo comprometido: %j",
        async (body) => {

            vi.mocked(getCommittedCapacityByTripId)
                .mockResolvedValue({
                    volume_l: 1500,
                    weight_g: 800000
                });

            const result = await updateTrip(tripId, body, carrierId);

            expect(result).toMatchObject({
                data: body,
                warnings: []
            });

            expect(updateTripInRepository).toHaveBeenCalledWith(
                trip,
                body,
                transaction
            );

            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        }
    );


    it("debe avisar de las solicitudes que superan la nueva capacidad disponible", async () => {

        // Capacidad comprometida
        vi.mocked(getCommittedCapacityByTripId)
            .mockResolvedValue({
                volume_l: 1500,
                weight_g: 800000
            });

        // Capacidad disponible después de la edición:
        // 500 litros y 300000 gramos
        vi.mocked(getPendingBookingsByTripId)
            .mockResolvedValue([
                // Cabe en la capacidad disponible
                { id: 5, volume_l: 500, weight_g: 300000 },

                // Supera el volumen disponible
                { id: 6, volume_l: 501, weight_g: 100000 },

                // Supera el peso disponible
                { id: 7, volume_l: 200, weight_g: 300001 },

                // También cabe individualmente
                { id: 8, volume_l: 500, weight_g: 300000 }
            ]);

        const body = {
            capacity_l: 2000,
            capacity_g: 1100000
        };

        const result = await updateTrip(tripId, body, carrierId);

        // Solo deben aparecer las solicitudes afectadas
        expect(result).toMatchObject({
            data: body,
            warnings: [
                {
                    code: "PENDING_BOOKINGS_WITH_INSUFFICIENT_CAPACITY",
                    message: "Hay solicitudes pendientes que superan la capacidad disponible",
                    booking_ids: [6, 7]
                }
            ]
        });

        expect(getPendingBookingsByTripId).toHaveBeenCalledWith(
            tripId,
            transaction
        );

        // La reducción se permite y las solicitudes siguen pendientes
        expect(updateTripInRepository).toHaveBeenCalledWith(
            trip,
            body,
            transaction
        );

        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
    });


    // ---------------------- COMBINACIÓN DE CAMBIOS -------------------- //

    it("no debe generar avisos de capacidad si las pendientes van a ser rechazadas por cambios esenciales", async () => {
    
        vi.mocked(getCommittedCapacityByTripId)
            .mockResolvedValue({
                volume_l: 0,
                weight_g: 0
            });
        
        vi.mocked(getPendingBookingsByTripId)
            .mockResolvedValue(pendingBookings);
        
        const result = await updateTrip(tripId, {
            pickup_point: "Nuevo almacén",
            capacity_l: 100,
            confirm_pending_rejection_ids: [5, 6]
        }, carrierId);
    
        expect(result).toMatchObject({
            data: {
                pickup_point: "Nuevo almacén",
                capacity_l: 100
            },
            warnings: []
        });
    
        // No se consultan dos veces las solicitudes pendientes
        expect(getPendingBookingsByTripId).toHaveBeenCalledTimes(1);
    
        expect(rejectBookingsByTripId).toHaveBeenCalledWith(
            tripId,
            ["pending"],
            transaction
        );
    
        expect(updateTripInRepository).toHaveBeenCalledWith(
            trip,
            {
                pickup_point: "Nuevo almacén",
                capacity_l: 100
            },
            transaction
        );
    });
    
    
    it("debe impedir toda la edición si la reducción de capacidad no es válida", async () => {
    
        vi.mocked(getCommittedCapacityByTripId)
            .mockResolvedValue({
                volume_l: 1500,
                weight_g: 800000
            });
        
        await expect(
            updateTrip(tripId, {
                pickup_point: "Nuevo almacén",
                capacity_l: 1000,
                confirm_pending_rejection_ids: [5, 6]
            }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 409
        });
    
        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        expect(updateTripInRepository).not.toHaveBeenCalled();
    });
    
    
    it("no debe rechazar reservas al aumentar la capacidad aunque se envíen identificadores de confirmación", async () => {
    
        await updateTrip(tripId, {
            capacity_l: 3000,
            confirm_pending_rejection_ids: [5, 6]
        }, carrierId);
    
        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        expect(getCommittedCapacityByTripId).not.toHaveBeenCalled();
        expect(getPendingBookingsByTripId).not.toHaveBeenCalled();
    
        expect(updateTripInRepository).toHaveBeenCalledWith(
            trip,
            { capacity_l: 3000 },
            transaction
        );
    });
    
    
    
    // ---------------------- ERRORES DE INTEGRACIÓN CON BOOKINGS -------------------- //
    
    it("no debe actualizar el viaje si falla la consulta de reservas", async () => {
    
        const error = new Error("Error al consultar las reservas");
    
        vi.mocked(hasBookingsByTripId)
            .mockRejectedValue(error);
    
        await expect(
            updateTrip(tripId, { destination_id: 2222 }, carrierId)
        ).rejects.toBe(error);
    
        expect(updateTripInRepository).not.toHaveBeenCalled();
    });
    
    
    it("no debe actualizar el viaje si falla el rechazo de las reservas", async () => {
    
        vi.mocked(getPendingBookingsByTripId)
            .mockResolvedValue(pendingBookings);
    
        const error = new Error("Error al rechazar las reservas");
    
        vi.mocked(rejectBookingsByTripId)
            .mockRejectedValue(error);
    
        await expect(
            updateTrip(tripId, {
                pickup_point: "Nuevo almacén",
                confirm_pending_rejection_ids: [5, 6]
            }, carrierId)
        ).rejects.toBe(error);
    
        expect(updateTripInRepository).not.toHaveBeenCalled();
    });
    
    
    it("debe propagar el error si falla la actualización después de rechazar las reservas", async () => {
    
        vi.mocked(getPendingBookingsByTripId)
            .mockResolvedValue(pendingBookings);
    
        vi.mocked(rejectBookingsByTripId)
            .mockResolvedValue(2);
    
        const error = new Error("Error al actualizar el viaje");
    
        vi.mocked(updateTripInRepository)
            .mockRejectedValue(error);
    
        await expect(
            updateTrip(tripId, {
                pickup_point: "Nuevo almacén",
                confirm_pending_rejection_ids: [5, 6]
            }, carrierId)
        ).rejects.toBe(error);
    
        expect(rejectBookingsByTripId).toHaveBeenCalledWith(
            tripId,
            ["pending"],
            transaction
        );
    
        expect(updateTripInRepository).toHaveBeenCalledWith(
            trip,
            { pickup_point: "Nuevo almacén" },
            transaction
        );
    
        expect(connection.transaction).toHaveBeenCalledTimes(1);
    });


    // ---------------------- ERRORES DEL REPOSITORIO -------------------- //

    it("debe propagar un error al consultar el viaje", async () => {

        const error = new Error("Error al consultar el viaje");

        vi.mocked(findTripByIdForUpdate)
            .mockRejectedValue(error);

        await expect(
            updateTrip(tripId, { capacity_l: 3000 }, carrierId)
        ).rejects.toBe(error);

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe propagar un error al actualizar el viaje", async () => {

        const error = new Error("Error al actualizar el viaje");

        vi.mocked(updateTripInRepository)
            .mockRejectedValue(error);

        await expect(
            updateTrip(tripId, { capacity_l: 3000 }, carrierId)
        ).rejects.toBe(error);
    });

});

// ---------------------- CANCELACIÓN DE VIAJES -------------------- //

describe("Servicio de cancelación de viajes", () => {

    const tripId = 100;
    const cancelDescription = "Avería en el vehículo";

    // Simular una transacción de Sequelize
    const transaction = {} as Transaction;

    let trip: Trip;


    // Simular la ejecución de una transacción gestionada
    async function executeTransaction<T>(
        callback: (transaction: Transaction) => PromiseLike<T>
    ): Promise<T> {

        return await callback(transaction);
    }


    beforeEach(() => {

        // Reiniciar los mocks antes de cada test
        vi.resetAllMocks();

        // Simular la transacción sin realizar una conexión a la BD
        vi.spyOn(connection, "transaction")
            .mockImplementation(
                executeTransaction as typeof connection.transaction
            );

        // Crear una instancia independiente del viaje para cada test
        trip = Trip.build({
            ...expectedTripData,
            id: tripId,
            status: "published",
            created_at: new Date(),
            updated_at: new Date()
        });

        // Simular la recuperación del viaje
        vi.mocked(findTripByIdForUpdate)
            .mockResolvedValue(trip);

        // Simular el rechazo de dos reservas
        vi.mocked(rejectBookingsByTripId)
            .mockResolvedValue(2);

        // Simular la devolución del viaje con el estado y motivo actualizados
        vi.mocked(updateTripStatus)
            .mockImplementation(async (currentTrip, status, _transaction, description) => {
            
                return Trip.build({
                    ...currentTrip.get({ plain: true }),
                    status,
                    cancel_description: description ?? null
                });
            });
    });


    afterEach(() => {

        // Restaurar el método original de Sequelize
        vi.restoreAllMocks();
    });



    // ---------------------- CANCELACIÓN CORRECTA -------------------- //

    it.each([0, 2])(
        "debe cancelar correctamente un viaje rechazando %i reservas",
        async (rejectedBookings) => {

            // Simular el número de reservas rechazadas
            vi.mocked(rejectBookingsByTripId)
                .mockResolvedValue(rejectedBookings);

            // Cancelar el viaje
            const result = await cancelTrip(tripId, carrierId, cancelDescription);

            // Comprobar el resultado de la cancelación
            expect(result.id).toBe(tripId);
            expect(result.status).toBe("cancelled");

            // Comprobar que se inicia una única transacción
            expect(connection.transaction).toHaveBeenCalledTimes(1);

            // Comprobar que se recupera y bloquea el viaje
            expect(findTripByIdForUpdate).toHaveBeenCalledTimes(1);
            expect(findTripByIdForUpdate).toHaveBeenCalledWith(
                tripId,
                transaction
            );

            // Comprobar que solo se rechazan las reservas
            // pendientes y confirmadas
            expect(rejectBookingsByTripId).toHaveBeenCalledTimes(1);
            expect(rejectBookingsByTripId).toHaveBeenCalledWith(
                tripId,
                ["pending", "confirmed"],
                transaction,
            );

            // Comprobar que se actualiza el estado del viaje
            // utilizando la misma transacción
            expect(updateTripStatus).toHaveBeenCalledTimes(1);
            expect(updateTripStatus).toHaveBeenCalledWith(
                trip,
                "cancelled",
                transaction,
                cancelDescription
            );

            // Comprobar que no se vuelve a consultar al usuario
            // porque los permisos se comprueban en los middlewares
            expect(findTripPublisherById).not.toHaveBeenCalled();
        }
    );


    it("debe permitir cancelar un viaje publicado cuya salida ya ha pasado", async () => {

        // Simular un viaje cuya salida estaba prevista hace una hora
        trip.departure_at = new Date(
            Date.now() - 60 * 60 * 1000
        );

        // Cancelar el viaje
        const result = await cancelTrip(tripId, carrierId, cancelDescription);

        // Comprobar que la fecha de salida no impide la cancelación
        expect(result.status).toBe("cancelled");

        expect(result.cancel_description).toBe(cancelDescription);

        expect(updateTripStatus).toHaveBeenCalledWith(
            trip,
            "cancelled",
            transaction,
            cancelDescription
        );
    });

    // ---------------------- MOTIVO DE CANCELACIÓN -------------------- //

    it("debe normalizar el motivo antes de almacenarlo", async () => {

        const result = await cancelTrip(
            tripId,
            carrierId,
            "   Avería en el vehículo   "
        );

        // Comprobar que el motivo se devuelve normalizado
        expect(result.cancel_description)
            .toBe(cancelDescription);

        // Comprobar que se almacena el motivo sin espacios en los extremos
        expect(updateTripStatus).toHaveBeenCalledWith(
            trip,
            "cancelled",
            transaction,
            cancelDescription
        );
    });


    it.each([
        { value: undefined },
        { value: null },
        { value: 123 },
        { value: true },
        { value: [] },
        { value: {} }
    ])(
        "debe rechazar un motivo que no sea un texto: $value",
        async ({ value }) => {

            await expect(
                cancelTrip(
                    tripId,
                    carrierId,
                    value as unknown as string
                )
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 400,
                message: "El motivo de la cancelación debe ser un texto"
            });

            // Comprobar que no se inicia ninguna transacción
            expect(connection.transaction).not.toHaveBeenCalled();

            // Comprobar que no se realizan consultas ni modificaciones
            expect(findTripByIdForUpdate).not.toHaveBeenCalled();
            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
            expect(updateTripStatus).not.toHaveBeenCalled();
        }
    );


    it.each([
        "",
        "   ",
        "\t\n"
    ])(
        "debe rechazar un motivo vacío o compuesto únicamente por espacios",
        async (value) => {

            await expect(
                cancelTrip(tripId, carrierId, value)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 400,
                message: "Debes introducir un motivo de la cancelación"
            });

            // Comprobar que no se inicia ninguna transacción
            expect(connection.transaction).not.toHaveBeenCalled();

            expect(findTripByIdForUpdate).not.toHaveBeenCalled();
            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
            expect(updateTripStatus).not.toHaveBeenCalled();
        }
    );



    // ---------------------- EXISTENCIA Y PROPIEDAD -------------------- //

    it("debe devolver 404 si el viaje no existe", async () => {

        // Simular un viaje inexistente
        vi.mocked(findTripByIdForUpdate)
            .mockResolvedValue(null);

        await expect(
            cancelTrip(tripId, carrierId, cancelDescription)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 404,
            message: "El viaje no existe"
        });

        // Comprobar que no se modifica ninguna reserva ni el viaje
        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        expect(updateTripStatus).not.toHaveBeenCalled();
    });


    it("debe devolver 403 si el viaje pertenece a otro transportista", async () => {

        // Asignar el viaje a otro transportista
        trip.carrier_id = 99;

        await expect(
            cancelTrip(tripId, carrierId, cancelDescription)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 403,
            message: "Solo puedes gestionar tus propios viajes"
        });

        // Comprobar que no se modifica ninguna reserva ni el viaje
        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        expect(updateTripStatus).not.toHaveBeenCalled();
    });



    // ---------------------- ESTADOS NO PERMITIDOS -------------------- //

    it.each([
        "cancelled",
        "in_transit",
        "completed"
    ] as const)(
        "debe devolver 409 si el viaje está en estado %s",
        async (status) => {

            // Establecer un estado que no permite la cancelación
            trip.status = status;

            await expect(
                cancelTrip(tripId, carrierId, cancelDescription)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 409,
                message: "Solo se pueden cancelar viajes publicados"
            });

            // Comprobar que no se modifica ninguna reserva ni el viaje
            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
            expect(updateTripStatus).not.toHaveBeenCalled();
        }
    );



    // ---------------------- GESTIÓN DE ERRORES -------------------- //

    it("debe propagar los errores producidos al consultar el viaje", async () => {

        // Simular un error durante la consulta del viaje
        const error = new Error("Error al consultar el viaje");

        vi.mocked(findTripByIdForUpdate)
            .mockRejectedValue(error);

        await expect(
            cancelTrip(tripId, carrierId, cancelDescription)
        ).rejects.toBe(error);

        // Comprobar que no se continúa con la cancelación
        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        expect(updateTripStatus).not.toHaveBeenCalled();
    });


    it("debe propagar los errores producidos al rechazar las reservas", async () => {

        // Simular un error en el servicio de Bookings
        const error = new Error("Error al rechazar las reservas");

        vi.mocked(rejectBookingsByTripId)
            .mockRejectedValue(error);

        await expect(
            cancelTrip(tripId, carrierId, cancelDescription)
        ).rejects.toBe(error);

        // Comprobar que no se intenta actualizar el viaje
        expect(updateTripStatus).not.toHaveBeenCalled();
    });


    it("debe propagar los errores producidos al actualizar el estado del viaje", async () => {

        // Simular un error durante la actualización del viaje
        const error = new Error("Error al cancelar el viaje");

        vi.mocked(updateTripStatus)
            .mockRejectedValue(error);

        await expect(
            cancelTrip(tripId, carrierId, cancelDescription)
        ).rejects.toBe(error);

        // Comprobar que el rechazo de reservas se había ejecutado
        // utilizando la misma transacción
        expect(rejectBookingsByTripId).toHaveBeenCalledWith(
            tripId,
            ["pending", "confirmed"],
            transaction
        );
    });

});


// ---------------------- SERVICIO DE INICIO DE VIAJES -------------------- //

describe("Servicio de inicio de viajes", () => {

    const tripId = 100;

    // Simular una transacción de Sequelize
    const transaction = {} as Transaction;

    let trip: Trip;


    // Simular la ejecución de una transacción gestionada
    async function executeTransaction<T>(
        callback: (transaction: Transaction) => PromiseLike<T>
    ): Promise<T> {

        return await callback(transaction);
    }


    beforeEach(() => {

        vi.resetAllMocks();

        // Simular la transacción sin realizar conexiones a la BD
        vi.spyOn(connection, "transaction")
            .mockImplementation(
                executeTransaction as typeof connection.transaction
            );

        // Crear una instancia independiente del viaje para cada test
        trip = Trip.build({
            ...expectedTripData,
            id: tripId,
            status: "published",
            created_at: new Date(),
            updated_at: new Date()
        });

        // Simular la recuperación y bloqueo del viaje
        vi.mocked(findTripByIdForUpdate)
            .mockResolvedValue(trip);

        // Simular la actualización de dos reservas asociadas
        vi.mocked(startTripBookings)
            .mockResolvedValue(2);

        // Simular la actualización del estado del viaje
        vi.mocked(updateTripStatus)
            .mockImplementation(async (currentTrip, status) => {

                return Trip.build({
                    ...currentTrip.get({ plain: true }),
                    status
                });
            });
    });


    afterEach(() => {

        // Restaurar el método original de Sequelize
        vi.restoreAllMocks();
    });



    // ---------------------- INICIO CORRECTO -------------------- //

    it("debe iniciar correctamente un viaje con reservas", async () => {

        const result = await startTrip(tripId, carrierId);

        // Comprobar el resultado devuelto por el servicio
        expect(result).toMatchObject({
            id: tripId,
            carrier_id: carrierId,
            status: "in_transit"
        });

        // Comprobar que solo se inicia una transacción
        expect(connection.transaction).toHaveBeenCalledTimes(1);

        // Comprobar que se recupera y bloquea el viaje
        expect(findTripByIdForUpdate).toHaveBeenCalledWith(
            tripId,
            transaction
        );

        // Comprobar que se delega la actualización de las reservas
        expect(startTripBookings).toHaveBeenCalledTimes(1);

        expect(startTripBookings).toHaveBeenCalledWith(
            tripId,
            transaction
        );

        // Comprobar que se actualiza el viaje con la misma transacción
        expect(updateTripStatus).toHaveBeenCalledTimes(1);

        expect(updateTripStatus).toHaveBeenCalledWith(
            trip,
            "in_transit",
            transaction
        );

        // Comprobar que no se duplica la lógica de rechazo
        expect(rejectBookingsByTripId).not.toHaveBeenCalled();

        // Comprobar que no se consultan nuevamente los datos del usuario
        expect(findTripPublisherById).not.toHaveBeenCalled();
    });


    it("debe permitir iniciar un viaje sin reservas", async () => {

        // Simular que no existen reservas que actualizar
        vi.mocked(startTripBookings)
            .mockResolvedValue(0);

        const result = await startTrip(tripId, carrierId);

        expect(result.status).toBe("in_transit");

        expect(updateTripStatus).toHaveBeenCalledWith(
            trip,
            "in_transit",
            transaction
        );
    });



    // ---------------------- FECHAS DEL VIAJE -------------------- //

    it("debe permitir iniciar un viaje antes de la hora prevista de salida", async () => {

        // Simular una salida prevista dentro de dos horas
        trip.departure_at = new Date(
            Date.now() + 2 * 60 * 60 * 1000
        );

        const result = await startTrip(tripId, carrierId);

        expect(result.status).toBe("in_transit");

        // Comprobar que se conserva la fecha prevista
        expect(result.departure_at).toEqual(trip.departure_at);

        expect(updateTripStatus).toHaveBeenCalledTimes(1);
    });


    it("debe permitir iniciar un viaje después de la hora prevista de salida", async () => {

        // Simular que la hora prevista de salida ya ha pasado
        trip.departure_at = new Date(
            Date.now() - 60 * 60 * 1000
        );

        const result = await startTrip(tripId, carrierId);

        expect(result.status).toBe("in_transit");

        // Comprobar que se conserva la fecha prevista
        expect(result.departure_at).toEqual(trip.departure_at);

        expect(updateTripStatus).toHaveBeenCalledTimes(1);
    });



    // ---------------------- EXISTENCIA Y PROPIEDAD -------------------- //

    it("debe devolver 404 si el viaje no existe", async () => {

        vi.mocked(findTripByIdForUpdate)
            .mockResolvedValue(null);

        await expect(
            startTrip(tripId, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 404,
            message: "El viaje no existe"
        });

        // Comprobar que no se modifican viajes ni reservas
        expect(startTripBookings).not.toHaveBeenCalled();
        expect(updateTripStatus).not.toHaveBeenCalled();
    });


    it("debe impedir iniciar un viaje de otro transportista", async () => {

        // Simular un viaje perteneciente a otro transportista
        trip.carrier_id = 99;

        await expect(
            startTrip(tripId, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 403,
            message: "Solo puedes gestionar tus propios viajes"
        });

        expect(startTripBookings).not.toHaveBeenCalled();
        expect(updateTripStatus).not.toHaveBeenCalled();
    });



    // ---------------------- ESTADOS DEL VIAJE -------------------- //

    it.each(["in_transit", "completed", "cancelled"] as const)(
        "debe impedir iniciar un viaje en estado %s",
        async (status) => {

            trip.status = status;

            await expect(
                startTrip(tripId, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 409,
                message: "Solo se pueden iniciar viajes publicados"
            });

            // Comprobar que no se modifica ningún estado
            expect(startTripBookings).not.toHaveBeenCalled();
            expect(updateTripStatus).not.toHaveBeenCalled();
        }
    );



    // ---------------------- ERRORES INESPERADOS -------------------- //

    it("debe propagar un error al recuperar el viaje", async () => {

        const error = new Error(
            "Error al recuperar el viaje"
        );

        vi.mocked(findTripByIdForUpdate)
            .mockRejectedValue(error);

        await expect(
            startTrip(tripId, carrierId)
        ).rejects.toBe(error);

        expect(startTripBookings).not.toHaveBeenCalled();
        expect(updateTripStatus).not.toHaveBeenCalled();
    });


    it("debe propagar un error al actualizar las reservas", async () => {

        const error = new Error(
            "Error al actualizar las reservas"
        );

        vi.mocked(startTripBookings)
            .mockRejectedValue(error);

        await expect(
            startTrip(tripId, carrierId)
        ).rejects.toBe(error);

        // Si falla la actualización de las reservas,
        // no debe ejecutarse la actualización del viaje
        expect(updateTripStatus).not.toHaveBeenCalled();
    });


    it("debe propagar un error al actualizar el estado del viaje", async () => {

        const error = new Error(
            "Error al actualizar el estado del viaje"
        );

        vi.mocked(updateTripStatus)
            .mockRejectedValue(error);

        await expect(
            startTrip(tripId, carrierId)
        ).rejects.toBe(error);

        // Comprobar que previamente se ha delegado
        // la actualización de las reservas en la misma transacción
        expect(startTripBookings).toHaveBeenCalledWith(
            tripId,
            transaction
        );
    });

});

// ---------------------- SERVICIO DE FINALIZACIÓN DE VIAJES -------------------- //

describe("Servicio de finalización de viajes", () => {

    const tripId = 100;

    // Simular una transacción de Sequelize
    const transaction = {} as Transaction;

    let trip: Trip;


    // Simular la ejecución de una transacción gestionada
    async function executeTransaction<T>(
        callback: (transaction: Transaction) => PromiseLike<T>
    ): Promise<T> {

        return await callback(transaction);
    }


    beforeEach(() => {

        vi.resetAllMocks();

        // Simular la transacción sin realizar conexiones a la BD
        vi.spyOn(connection, "transaction")
            .mockImplementation(
                executeTransaction as typeof connection.transaction
            );

        // Crear una instancia independiente del viaje para cada test
        trip = Trip.build({
            ...expectedTripData,
            id: tripId,
            status: "in_transit",
            created_at: new Date(),
            updated_at: new Date()
        });

        // Simular la recuperación y bloqueo del viaje
        vi.mocked(findTripByIdForUpdate)
            .mockResolvedValue(trip);

        // Simular la actualización de dos reservas asociadas
        vi.mocked(completeTripBookings)
            .mockResolvedValue(2);

        // Simular la actualización del estado del viaje
        vi.mocked(updateTripStatus)
            .mockImplementation(async (currentTrip, status) => {

                return Trip.build({
                    ...currentTrip.get({ plain: true }),
                    status
                });
            });
    });


    afterEach(() => {

        // Restaurar el método original de Sequelize
        vi.restoreAllMocks();
    });



    // ---------------------- FINALIZACIÓN CORRECTA -------------------- //

    it("debe finalizar correctamente un viaje con reservas", async () => {

        const result = await completeTrip(tripId, carrierId);

        // Comprobar el resultado devuelto por el servicio
        expect(result).toMatchObject({
            id: tripId,
            carrier_id: carrierId,
            status: "completed"
        });

        // Comprobar que solo se inicia una transacción
        expect(connection.transaction).toHaveBeenCalledTimes(1);

        // Comprobar que se recupera y bloquea el viaje
        expect(findTripByIdForUpdate).toHaveBeenCalledWith(
            tripId,
            transaction
        );

        // Comprobar que se delega la finalización de las reservas
        expect(completeTripBookings).toHaveBeenCalledTimes(1);

        expect(completeTripBookings).toHaveBeenCalledWith(
            tripId,
            transaction
        );

        // Comprobar que se actualiza el viaje con la misma transacción
        expect(updateTripStatus).toHaveBeenCalledTimes(1);

        expect(updateTripStatus).toHaveBeenCalledWith(
            trip,
            "completed",
            transaction
        );

        // Comprobar que no se ejecutan otras operaciones de reservas
        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        expect(startTripBookings).not.toHaveBeenCalled();

        // Comprobar que no se consultan nuevamente los datos del usuario
        expect(findTripPublisherById).not.toHaveBeenCalled();
    });


    it("debe permitir finalizar un viaje sin reservas", async () => {

        // Simular que no existen reservas que actualizar
        vi.mocked(completeTripBookings)
            .mockResolvedValue(0);

        const result = await completeTrip(tripId, carrierId);

        expect(result.status).toBe("completed");

        expect(updateTripStatus).toHaveBeenCalledWith(
            trip,
            "completed",
            transaction
        );
    });



    // ---------------------- FECHAS DEL VIAJE -------------------- //

    it("debe permitir finalizar un viaje antes de la hora prevista de llegada", async () => {

        // Simular un viaje con llegada prevista dentro de dos horas
        trip.departure_at = new Date(
            Date.now() - 60 * 60 * 1000
        );

        trip.arrival_at = new Date(
            Date.now() + 2 * 60 * 60 * 1000
        );

        // Conservar las fechas previstas
        const departureAt = trip.departure_at;
        const arrivalAt = trip.arrival_at;

        const result = await completeTrip(tripId, carrierId);

        expect(result.status).toBe("completed");

        // Comprobar que no se modifican las fechas previstas
        expect(result.departure_at).toEqual(departureAt);
        expect(result.arrival_at).toEqual(arrivalAt);

        expect(updateTripStatus).toHaveBeenCalledTimes(1);
    });


    it("debe permitir finalizar un viaje después de la hora prevista de llegada", async () => {

        // Simular un viaje cuya hora prevista de llegada ya ha pasado
        trip.departure_at = new Date(
            Date.now() - 5 * 60 * 60 * 1000
        );

        trip.arrival_at = new Date(
            Date.now() - 60 * 60 * 1000
        );

        // Conservar las fechas previstas
        const departureAt = trip.departure_at;
        const arrivalAt = trip.arrival_at;

        const result = await completeTrip(tripId, carrierId);

        expect(result.status).toBe("completed");

        expect(result.departure_at).toEqual(departureAt);
        expect(result.arrival_at).toEqual(arrivalAt);

        expect(updateTripStatus).toHaveBeenCalledTimes(1);
    });



    // ---------------------- EXISTENCIA Y PROPIEDAD -------------------- //

    it("debe devolver 404 si el viaje no existe", async () => {

        vi.mocked(findTripByIdForUpdate)
            .mockResolvedValue(null);

        await expect(
            completeTrip(tripId, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 404,
            message: "El viaje no existe"
        });

        // Comprobar que no se modifican viajes ni reservas
        expect(completeTripBookings).not.toHaveBeenCalled();
        expect(updateTripStatus).not.toHaveBeenCalled();
    });


    it("debe impedir finalizar un viaje de otro transportista", async () => {

        // Simular un viaje perteneciente a otro transportista
        trip.carrier_id = 99;

        await expect(
            completeTrip(tripId, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 403,
            message: "Solo puedes gestionar tus propios viajes"
        });

        expect(completeTripBookings).not.toHaveBeenCalled();
        expect(updateTripStatus).not.toHaveBeenCalled();
    });



    // ---------------------- ESTADOS DEL VIAJE -------------------- //

    it.each(["published", "completed", "cancelled"] as const)(
        "debe impedir finalizar un viaje en estado %s",
        async (status) => {

            trip.status = status;

            await expect(
                completeTrip(tripId, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 409,
                message: "Solo se pueden finalizar viajes en tránsito"
            });

            // Comprobar que no se modifica ningún estado
            expect(completeTripBookings).not.toHaveBeenCalled();
            expect(updateTripStatus).not.toHaveBeenCalled();
        }
    );



    // ---------------------- ERRORES INESPERADOS -------------------- //

    it("debe propagar un error al recuperar el viaje", async () => {

        const error = new Error(
            "Error al recuperar el viaje"
        );

        vi.mocked(findTripByIdForUpdate)
            .mockRejectedValue(error);

        await expect(
            completeTrip(tripId, carrierId)
        ).rejects.toBe(error);

        expect(completeTripBookings).not.toHaveBeenCalled();
        expect(updateTripStatus).not.toHaveBeenCalled();
    });


    it("debe propagar un error al actualizar las reservas", async () => {

        const error = new Error(
            "Error al actualizar las reservas"
        );

        vi.mocked(completeTripBookings)
            .mockRejectedValue(error);

        await expect(
            completeTrip(tripId, carrierId)
        ).rejects.toBe(error);

        // Si falla la actualización de las reservas,
        // no debe ejecutarse la actualización del viaje
        expect(updateTripStatus).not.toHaveBeenCalled();
    });


    it("debe propagar un error al actualizar el estado del viaje", async () => {

        const error = new Error(
            "Error al actualizar el estado del viaje"
        );

        vi.mocked(updateTripStatus)
            .mockRejectedValue(error);

        await expect(
            completeTrip(tripId, carrierId)
        ).rejects.toBe(error);

        // Comprobar que se ha delegado previamente
        // la actualización de las reservas en la misma transacción
        expect(completeTripBookings).toHaveBeenCalledWith(
            tripId,
            transaction
        );
    });

});