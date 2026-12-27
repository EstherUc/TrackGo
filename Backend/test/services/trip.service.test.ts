import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import {
    publishTrip,
    getMyTrips,
    updateTrip
} from "../../src/services/trip.service.ts";

import {
    createTrip,
    findTripPublisherById,
    findMyTrips,
    findTripByIdForUpdate,
    updateTrip as updateTripInRepository
} from "../../src/repositories/trip.repository.ts";

import type {
    CreateTripBody,
    CreateTripData,
    MyTripsFilters,
    UpdateTripBody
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
    updateTrip: vi.fn()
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



    // ---------------------- INTEGRACIÓN PENDIENTE CON RESERVAS -------------------- //

    // Tests provisionales hasta integrar los métodos de Bookings

    const pendingChanges: UpdateTripBody[] = [
        { origin_id: 1111 },
        { destination_id: 2222 },
        { pickup_point: "Nuevo punto de recogida" },
        { delivery_point: "Nuevo punto de entrega" },
        { departure_at: new Date(now + 25 * 60 * 60 * 1000).toISOString() },
        { arrival_at: new Date(now + 49 * 60 * 60 * 1000).toISOString() },
        { price_per_m3_cents: 4000 },
        { min_price_cents: 0 },
        { capacity_l: 2000 },
        { capacity_g: 1000000 },
        { capacity_l: 3000, capacity_g: 1000000 }
    ];


    it.each(pendingChanges)(
        "debe impedir provisionalmente cambios pendientes de integrar con reservas: %j",
        async (body) => {

            await expect(
                updateTrip(tripId, body, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 501
            });

            expect(updateTripInRepository).not.toHaveBeenCalled();
        }
    );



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