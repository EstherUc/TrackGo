import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import request from "supertest";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";

import tripRouter from "../../src/routes/trip.routes.ts";
import { errorHandler } from "../../src/middlewares/error.middleware.ts";

import { findUserAuthDataById } from "../../src/repositories/auth.repository.ts";

import {
    createTrip,
    findTripPublisherById,
    findMyTrips,
    findTripByIdForUpdate,
    updateTrip as updateTripInRepository,
    updateTripStatus
} from "../../src/repositories/trip.repository.ts";

import { User, Trip } from "../../src/models/models.ts";

import type {
    UserRole,
    VerificationStatus
} from "../../src/models/user.model.ts";

import type { CreateTripBody } from "../../src/types/trip.types.ts";
import { env } from "../../src/config/env.ts";
import bookingRepository from "../../src/repositories/booking.repository.ts";
import connection from "../../src/config/db.ts";
import type { Transaction } from "sequelize";



// ---------------------- MOCKS -------------------- //

// Simular las consultas del repositorio de autenticación
vi.mock("../../src/repositories/auth.repository.ts", () => ({
    findUserAuthDataById: vi.fn()
}));


// Simular las consultas del repositorio de viajes
vi.mock("../../src/repositories/trip.repository.ts", () => ({
    createTrip: vi.fn(),
    findTripPublisherById: vi.fn(),
    findMyTrips: vi.fn(),
    findTripByIdForUpdate: vi.fn(),
    updateTrip: vi.fn(),
    updateTripStatus: vi.fn()
}));

// Simular las operaciones de reservas utilizadas por Trips
vi.mock("../../src/repositories/booking.repository.ts", () => ({
    default: {
        existsByTripId: vi.fn(),
        getCommittedCapacityByTripId: vi.fn(),
        getPendingBookingsByTripId: vi.fn(),
        hasConfirmedBookingsByTripId: vi.fn(),
        rejectBookingsByTripId: vi.fn(),
        startTripBookings: vi.fn(),
        completeTripBookings: vi.fn(),
    }
}));



// ---------------------- APLICACIÓN DE PRUEBA -------------------- //

const app = express();

app.use(express.json());
app.use(cookieParser());

// Registrar el enrutador real de viajes
app.use("/trips", tripRouter);

// Registrar el middleware centralizado de errores
app.use(errorHandler);



// ---------------------- DATOS DE PRUEBA -------------------- //

const carrierId = 2;

const now = Date.now();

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


// Construir un viaje de prueba sin guardarlo en la BD
const createdTrip = Trip.build({
    ...validTripBody,
    id: 100,
    carrier_id: carrierId,
    departure_at: new Date(validTripBody.departure_at),
    arrival_at: new Date(validTripBody.arrival_at),
    status: "published",
    created_at: new Date(),
    updated_at: new Date()
});



// ---------------------- FUNCIONES AUXILIARES -------------------- //

// Generar un token válido con la misma estructura que utiliza Auth
function createTestToken(userId: number){

    return jwt.sign(
        { _id: userId.toString() },
        env.JWT_SECRET,
        { expiresIn: "1h" }
    );
}


// Simular los datos de un usuario autenticado
function mockAuthenticatedUser(
    role: UserRole,
    verificationStatus: VerificationStatus | null
){

    const user = User.build({
        id: carrierId,
        name: "Usuario de prueba",
        company_name: "Empresa de prueba",
        email: "usuario@example.com",
        password_hash: "hash-de-prueba",
        role,
        verification_status: verificationStatus,
        verified_by: verificationStatus === "verified" ? 1 : null,
        created_at: new Date()
    });

    // Simular la consulta realizada por el middleware de autenticación
    vi.mocked(findUserAuthDataById).mockResolvedValue({
        id: user.id,
        role: user.role,
        verification_status: user.verification_status
    });

    // Simular la consulta realizada por el servicio de viajes
    vi.mocked(findTripPublisherById).mockResolvedValue(user);
}



// ---------------------- TESTS DE PUBLICACIÓN DE VIAJES -------------------- //

describe("Ruta de publicación de viajes", () => {

    beforeEach(() => {

        vi.resetAllMocks();

        // Simular un transportista verificado
        mockAuthenticatedUser("carrier", "verified");

        // Simular la creación del viaje
        vi.mocked(createTrip).mockResolvedValue(createdTrip);
    });



    // ---------------------- AUTENTICACIÓN -------------------- //

    it("debe devolver 401 si no se proporciona un token", async () => {

        const response = await request(app)
            .post("/trips")
            .send(validTripBody);

        expect(response.status).toBe(401);

        expect(findUserAuthDataById).not.toHaveBeenCalled();
        expect(createTrip).not.toHaveBeenCalled();
    });


    it("debe comprobar la autenticación antes de validar el body", async () => {

        // Enviar datos inválidos sin estar autenticado
        const response = await request(app)
            .post("/trips")
            .send({});

        // Debe responder con un error de autenticación, no de validación
        expect(response.status).toBe(401);

        expect(createTrip).not.toHaveBeenCalled();
    });


    it("debe devolver 401 si el usuario del token no existe", async () => {

        vi.mocked(findUserAuthDataById).mockResolvedValue(null);

        const response = await request(app)
            .post("/trips")
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send(validTripBody);

        expect(response.status).toBe(401);

        expect(createTrip).not.toHaveBeenCalled();
    });



    // ---------------------- PERMISOS -------------------- //

    it.each(["client", "admin"] as const)(
        "debe devolver 403 si el usuario tiene el rol %s",
        async (role) => {

            mockAuthenticatedUser(role, null);

            const response = await request(app)
                .post("/trips")
                .set("Cookie", `token=${createTestToken(carrierId)}`)
                .send(validTripBody);

            expect(response.status).toBe(403);

            expect(createTrip).not.toHaveBeenCalled();
        }
    );


    it.each(["pending", "rejected"] as const)(
        "debe devolver 403 si el transportista tiene verificación %s",
        async (verificationStatus) => {

            mockAuthenticatedUser("carrier", verificationStatus);

            const response = await request(app)
                .post("/trips")
                .set("Cookie", `token=${createTestToken(carrierId)}`)
                .send(validTripBody);

            expect(response.status).toBe(403);

            expect(createTrip).not.toHaveBeenCalled();
        }
    );



    // ---------------------- VALIDACIONES -------------------- //

    it("debe devolver 400 si los datos del viaje no son válidos", async () => {

        const response = await request(app)
            .post("/trips")
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send({
                ...validTripBody,
                capacity_l: -10
            });

        expect(response.status).toBe(400);

        expect(createTrip).not.toHaveBeenCalled();
    });



    // ---------------------- PUBLICACIÓN CORRECTA -------------------- //

    it("debe publicar un viaje utilizando la cookie de autenticación", async () => {

        const response = await request(app)
            .post("/trips")
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send(validTripBody);

        expect(response.status).toBe(201);

        expect(response.body.data).toMatchObject({
            id: createdTrip.id,
            carrier_id: carrierId,
            status: "published"
        });

        expect(createTrip).toHaveBeenCalledTimes(1);

        // Comprobar que se utiliza el identificador autenticado
        expect(createTrip).toHaveBeenCalledWith(
            expect.objectContaining({
                carrier_id: carrierId
            }),
            undefined
        );
    });


    it("debe publicar un viaje utilizando un token Bearer", async () => {

        const response = await request(app)
            .post("/trips")
            .set("Authorization", `Bearer ${createTestToken(carrierId)}`)
            .send(validTripBody);

        expect(response.status).toBe(201);

        expect(createTrip).toHaveBeenCalledTimes(1);
    });



    // ---------------------- SEGURIDAD -------------------- //

    it("debe ignorar el identificador del transportista enviado en el body", async () => {

        const response = await request(app)
            .post("/trips")
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send({
                ...validTripBody,
                carrier_id: 999,
                status: "completed"
            });

        expect(response.status).toBe(201);

        // Comprobar que el viaje pertenece al usuario autenticado
        expect(createTrip).toHaveBeenCalledWith(
            expect.objectContaining({
                carrier_id: carrierId
            }),
            undefined
        );

        // Comprobar que no se permite establecer el estado desde el body
        const tripData = vi.mocked(createTrip).mock.calls[0]?.[0];

        expect(tripData).not.toHaveProperty("status");
    });

});



// ---------------------- TESTS DE CONSULTA DE MIS VIAJES -------------------- //

describe("Ruta de consulta de mis viajes", () => {

    beforeEach(() => {

        // Reiniciar los mocks antes de cada test
        vi.resetAllMocks();

        // Simular un transportista verificado
        mockAuthenticatedUser("carrier", "verified");

        // Simular los viajes devueltos por el repositorio
        vi.mocked(findMyTrips).mockResolvedValue({
            rows: [createdTrip],
            count: 1
        });
    });



    // ---------------------- AUTENTICACIÓN -------------------- //

    it("debe devolver 401 si no se proporciona un token", async () => {

        // Realizar una petición sin autenticación
        const response = await request(app)
            .get("/trips/my-trips");

        // Comprobar el código y mensaje del error
        expect(response.status).toBe(401);
        expect(response.body).toEqual({
            error: "No estás autenticado"
        });

        // Comprobar que no se han realizado consultas
        expect(findUserAuthDataById).not.toHaveBeenCalled();
        expect(findMyTrips).not.toHaveBeenCalled();
    });


    it("debe comprobar la autenticación antes de validar los filtros", async () => {

        // Enviar filtros inválidos sin estar autenticado
        const response = await request(app)
            .get("/trips/my-trips")
            .query({
                page: "0"
            });

        // Debe responder con un error de autenticación, no de validación
        expect(response.status).toBe(401);

        // Comprobar que no se han consultado los viajes
        expect(findMyTrips).not.toHaveBeenCalled();
    });


    it("debe devolver 401 si el usuario del token no existe", async () => {

        // Simular que el usuario autenticado no existe
        vi.mocked(findUserAuthDataById).mockResolvedValue(null);

        // Realizar la petición con un token válido
        const response = await request(app)
            .get("/trips/my-trips")
            .set("Cookie", `token=${createTestToken(carrierId)}`);

        // Comprobar el código HTTP
        expect(response.status).toBe(401);

        // Comprobar que no se han consultado los viajes
        expect(findMyTrips).not.toHaveBeenCalled();
    });



    // ---------------------- PERMISOS -------------------- //

    it.each(["client", "admin"] as const)(
        "debe devolver 403 si el usuario tiene el rol %s",
        async (role) => {

            // Simular un usuario con un rol no permitido
            mockAuthenticatedUser(role, null);

            // Realizar la petición autenticada
            const response = await request(app)
                .get("/trips/my-trips")
                .set("Cookie", `token=${createTestToken(carrierId)}`);

            // Comprobar el código y mensaje del error
            expect(response.status).toBe(403);
            expect(response.body).toEqual({
                error: "Solo los transportistas pueden consultar sus propios viajes"
            });

            // Comprobar que no se han consultado los viajes
            expect(findMyTrips).not.toHaveBeenCalled();
        }
    );


    it.each(["verified", "pending", "rejected"] as const)(
        "debe permitir consultar los viajes si el transportista tiene verificación %s",
        async (verificationStatus) => {

            // Simular un transportista con el estado de verificación indicado
            mockAuthenticatedUser("carrier", verificationStatus);

            // Realizar una petición autenticada sin filtros
            const response = await request(app)
                .get("/trips/my-trips")
                .set("Cookie", `token=${createTestToken(carrierId)}`);

            // Comprobar que puede acceder a sus viajes
            expect(response.status).toBe(200);

            // Comprobar que se devuelven los viajes y la paginación
            expect(response.body).toEqual({
                data: [JSON.parse(JSON.stringify(createdTrip))],
                pagination: {
                    page: 1,
                    limit: 20,
                    total: 1,
                    total_pages: 1
                }
            });

            // Comprobar que se consulta una sola vez el repositorio
            expect(findMyTrips).toHaveBeenCalledTimes(1);

            // Comprobar que se utiliza el identificador autenticado
            // y los valores predeterminados del servicio
            expect(findMyTrips).toHaveBeenCalledWith(
                carrierId,
                {
                    page: 1,
                    limit: 20,
                    sort_by: "departure_at",
                    sort_order: "desc"
                }
            );
        }
    );



    // ---------------------- VALIDACIONES -------------------- //

    it("debe devolver 400 si los filtros no son válidos", async () => {

        // Realizar una petición con un límite superior al permitido
        const response = await request(app)
            .get("/trips/my-trips")
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .query({
                limit: "101"
            });

        // Comprobar el código y mensaje del error
        expect(response.status).toBe(400);
        expect(response.body).toEqual({
            error: "El límite de resultados debe ser un entero entre 1 y 100" 
        });

        // Comprobar que no se ha consultado el repositorio de viajes
        expect(findMyTrips).not.toHaveBeenCalled();
    });



    // ---------------------- REGLAS DE NEGOCIO -------------------- //

    it("debe devolver 400 si la fecha inicial es posterior a la final", async () => {

        // Realizar una petición con un intervalo de fechas incorrecto
        const response = await request(app)
            .get("/trips/my-trips")
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .query({
                departure_from: "2027-01-31T00:00:00Z",
                departure_to: "2027-01-01T00:00:00Z"
            });

        // Comprobar el código y mensaje del error
        expect(response.status).toBe(400);
        expect(response.body).toEqual({
            error: "La fecha inicial no puede ser posterior a la fecha final"
        });

        // Comprobar que no se han consultado los viajes
        expect(findMyTrips).not.toHaveBeenCalled();
    });


    it("debe devolver 400 si el filtro de viajes futuros es incompatible con el estado", async () => {

        // Solicitar viajes futuros con un estado incompatible
        const response = await request(app)
            .get("/trips/my-trips")
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .query({
                upcoming: "true",
                status: "completed"
            });

        // Comprobar el código y mensaje del error
        expect(response.status).toBe(400);
        expect(response.body).toEqual({
            error: "El filtro de viajes futuros solo es compatible con el estado published"
        });

        // Comprobar que no se han consultado los viajes
        expect(findMyTrips).not.toHaveBeenCalled();
    });



    // ---------------------- CONSULTA CON FILTROS -------------------- //

    it("debe consultar los viajes con los filtros recibidos utilizando un token Bearer", async () => {

        // Preparar el intervalo de fechas
        const departureFrom = new Date(now);
        const departureTo = new Date(now + 48 * 60 * 60 * 1000);

        // Simular una página de resultados del repositorio
        vi.mocked(findMyTrips).mockResolvedValue({
            rows: [createdTrip],
            count: 11
        });

        // Realizar una petición autenticada con todos los filtros
        const response = await request(app)
            .get("/trips/my-trips")
            .set("Authorization", `Bearer ${createTestToken(carrierId)}`)
            .query({
                status: "published",
                origin_id: "1057",
                destination_id: "4455",
                departure_from: departureFrom.toISOString(),
                departure_to: departureTo.toISOString(),
                upcoming: "true",
                page: "2",
                limit: "10",
                sort_by: "destination",
                sort_order: "asc"
            });

        // Comprobar el código HTTP
        expect(response.status).toBe(200);

        // Comprobar la respuesta paginada
        expect(response.body).toEqual({
            data: [JSON.parse(JSON.stringify(createdTrip))],
            pagination: {
                page: 2,
                limit: 10,
                total: 11,
                total_pages: 2
            }
        });

        // Comprobar que se consulta una sola vez el repositorio
        expect(findMyTrips).toHaveBeenCalledTimes(1);

        // Comprobar que los filtros llegan al repositorio
        // correctamente convertidos a sus tipos correspondientes
        expect(findMyTrips).toHaveBeenCalledWith(
            carrierId,
            {
                status: "published",
                origin_id: 1057,
                destination_id: 4455,
                departure_from: departureFrom,
                departure_to: departureTo,
                upcoming: true,
                page: 2,
                limit: 10,
                sort_by: "destination",
                sort_order: "asc"
            }
        );
    });


    it("debe devolver 200 y una lista vacía cuando no existen viajes", async () => {

        // Simular que el repositorio no encuentra viajes
        vi.mocked(findMyTrips).mockResolvedValue({
            rows: [],
            count: 0
        });

        // Realizar una petición autenticada
        const response = await request(app)
            .get("/trips/my-trips")
            .set("Cookie", `token=${createTestToken(carrierId)}`);

        // Comprobar que devuelve una respuesta correcta
        expect(response.status).toBe(200);

        // Comprobar la lista vacía y la información de paginación
        expect(response.body).toEqual({
            data: [],
            pagination: {
                page: 1,
                limit: 20,
                total: 0,
                total_pages: 0
            }
        });

        // Comprobar que se han consultado los viajes
        expect(findMyTrips).toHaveBeenCalledTimes(1);
    });



    // ---------------------- SEGURIDAD -------------------- //

    it("debe ignorar el identificador de otro transportista enviado en la query", async () => {

        // Intentar consultar los viajes de otro transportista
        // mediante parámetros adicionales
        const response = await request(app)
            .get("/trips/my-trips")
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .query({
                carrier_id: 999,
                userId: 999
            });

        // Comprobar que la consulta se realiza correctamente
        expect(response.status).toBe(200);

        // Comprobar que solo se consulta el identificador autenticado
        expect(findMyTrips).toHaveBeenCalledTimes(1);
        expect(findMyTrips).toHaveBeenCalledWith(
            carrierId,
            {
                page: 1,
                limit: 20,
                sort_by: "departure_at",
                sort_order: "desc"
            }
        );
    });

});

// ---------------------- TESTS DE EDICIÓN DE VIAJES -------------------- //

describe("Ruta de edición de viajes", () => {

    const tripId = 100;
    const url = `/trips/${tripId}`;

    const validUpdateBody = {
        capacity_l: 3000
    };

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

        // Simular un transportista verificado
        mockAuthenticatedUser("carrier", "verified");

        // Crear una instancia independiente del viaje para cada test
        trip = Trip.build({
            ...createdTrip.get({ plain: true })
        });

        // Simular la transacción sin realizar conexiones a la BD
        vi.spyOn(connection, "transaction")
            .mockImplementation(
                executeTransaction as typeof connection.transaction
            );

        // Simular la recuperación del viaje
        vi.mocked(findTripByIdForUpdate)
            .mockResolvedValue(trip);

        // Simular la actualización del viaje
        vi.mocked(updateTripInRepository)
            .mockImplementation(async (currentTrip, data) => {

                return Trip.build({
                    ...currentTrip.get({ plain: true }),
                    ...data
                });
            });

        // Simular un viaje sin solicitudes ni capacidad comprometida
        vi.mocked(bookingRepository.existsByTripId)
            .mockResolvedValue(false);

        vi.mocked(bookingRepository.hasConfirmedBookingsByTripId)
            .mockResolvedValue(false);

        vi.mocked(bookingRepository.getCommittedCapacityByTripId)
            .mockResolvedValue({
                volume_l: 0,
                weight_g: 0
            });

        vi.mocked(bookingRepository.getPendingBookingsByTripId)
            .mockResolvedValue([]);

        vi.mocked(bookingRepository.rejectBookingsByTripId)
            .mockResolvedValue(0);
    });


    afterEach(() => {

        // Restaurar el método original de Sequelize
        vi.restoreAllMocks();
    });



    // ---------------------- AUTENTICACIÓN -------------------- //

    it("debe devolver 401 si no se proporciona un token", async () => {

        const response = await request(app)
            .patch(url)
            .send(validUpdateBody);

        expect(response.status).toBe(401);

        expect(response.body).toEqual({
            error: "No estás autenticado"
        });

        expect(findUserAuthDataById).not.toHaveBeenCalled();
        expect(connection.transaction).not.toHaveBeenCalled();
    });


    it("debe comprobar la autenticación antes de validar el body", async () => {

        const response = await request(app)
            .patch(url)
            .send({});

        expect(response.status).toBe(401);

        expect(connection.transaction).not.toHaveBeenCalled();
    });


    it("debe devolver 401 si el usuario del token no existe", async () => {

        vi.mocked(findUserAuthDataById)
            .mockResolvedValue(null);

        const response = await request(app)
            .patch(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send(validUpdateBody);

        expect(response.status).toBe(401);

        expect(connection.transaction).not.toHaveBeenCalled();
    });



    // ---------------------- PERMISOS -------------------- //

    it.each(["client", "admin"] as const)(
        "debe devolver 403 si el usuario tiene el rol %s",
        async (role) => {

            mockAuthenticatedUser(role, null);

            const response = await request(app)
                .patch(url)
                .set("Cookie", `token=${createTestToken(carrierId)}`)
                .send(validUpdateBody);

            expect(response.status).toBe(403);

            expect(findTripByIdForUpdate).not.toHaveBeenCalled();
            expect(updateTripInRepository).not.toHaveBeenCalled();
        }
    );


    it.each(["pending", "rejected"] as const)(
        "debe devolver 403 si la verificación está en estado %s",
        async (verificationStatus) => {

            mockAuthenticatedUser("carrier", verificationStatus);

            const response = await request(app)
                .patch(url)
                .set("Cookie", `token=${createTestToken(carrierId)}`)
                .send(validUpdateBody);

            expect(response.status).toBe(403);

            expect(updateTripInRepository).not.toHaveBeenCalled();
        }
    );


    it("debe impedir editar el viaje de otro transportista", async () => {

        trip.carrier_id = 99;

        const response = await request(app)
            .patch(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send(validUpdateBody);

        expect(response.status).toBe(403);

        expect(response.body).toEqual({
            error: "Solo puedes editar tus propios viajes"
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });



    // ---------------------- VALIDACIONES -------------------- //

    it("debe devolver 400 si el identificador del viaje no es válido", async () => {

        const response = await request(app)
            .patch("/trips/abc")
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send(validUpdateBody);

        expect(response.status).toBe(400);

        expect(connection.transaction).not.toHaveBeenCalled();
    });


    it.each([
        { capacity_l: -10 },
        {},
        { capacity_l: 3000, carrier_id: 99 },
        { capacity_l: 3000, status: "completed" },
        {
            pickup_point: "Nuevo almacén",
            confirm_pending_rejection_ids: [5, 5]
        }
    ])(
        "debe devolver 400 ante datos de edición incorrectos: %j",
        async (body) => {

            const response = await request(app)
                .patch(url)
                .set("Cookie", `token=${createTestToken(carrierId)}`)
                .send(body);

            expect(response.status).toBe(400);

            // El validador debe impedir que se ejecute el servicio
            expect(connection.transaction).not.toHaveBeenCalled();
            expect(updateTripInRepository).not.toHaveBeenCalled();
        }
    );



    // ---------------------- EDICIÓN CORRECTA -------------------- //

    it("debe permitir editar un viaje utilizando la cookie de autenticación", async () => {

        const response = await request(app)
            .patch(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send(validUpdateBody);

        expect(response.status).toBe(200);

        expect(response.body).toMatchObject({
            data: {
                id: tripId,
                carrier_id: carrierId,
                capacity_l: 3000,
                status: "published"
            },
            warnings: []
        });

        expect(findTripByIdForUpdate).toHaveBeenCalledWith(
            tripId,
            transaction
        );

        expect(updateTripInRepository).toHaveBeenCalledWith(
            trip,
            validUpdateBody,
            transaction
        );
    });


    it("debe permitir editar un viaje utilizando un token Bearer", async () => {

        const response = await request(app)
            .patch(url)
            .set("Authorization", `Bearer ${createTestToken(carrierId)}`)
            .send(validUpdateBody);

        expect(response.status).toBe(200);

        expect(updateTripInRepository).toHaveBeenCalledTimes(1);
    });



    // ---------------------- REGLAS DE NEGOCIO -------------------- //

    it("debe devolver 404 si el viaje no existe", async () => {

        vi.mocked(findTripByIdForUpdate)
            .mockResolvedValue(null);

        const response = await request(app)
            .patch(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send(validUpdateBody);

        expect(response.status).toBe(404);

        expect(response.body).toEqual({
            error: "El viaje no existe"
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe impedir modificar el destino si existen solicitudes de reserva", async () => {

        vi.mocked(bookingRepository.existsByTripId)
            .mockResolvedValue(true);

        const response = await request(app)
            .patch(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send({
                destination_id: 2222
            });

        expect(response.status).toBe(409);

        expect(bookingRepository.existsByTripId)
            .toHaveBeenCalledWith(tripId, transaction);

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe devolver un aviso cuando una reducción afecta a solicitudes pendientes", async () => {

        vi.mocked(bookingRepository.getCommittedCapacityByTripId)
            .mockResolvedValue({
                volume_l: 1500,
                weight_g: 800000
            });

        vi.mocked(bookingRepository.getPendingBookingsByTripId)
            .mockResolvedValue([
                {
                    id: 5,
                    volume_l: 750,
                    weight_g: 200000
                }
            ]);

        const response = await request(app)
            .patch(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send({
                capacity_l: 2000
            });

        expect(response.status).toBe(200);

        expect(response.body).toMatchObject({
            data: {
                capacity_l: 2000
            },
            warnings: [
                {
                    code: "PENDING_BOOKINGS_WITH_INSUFFICIENT_CAPACITY",
                    message: "Hay solicitudes pendientes que superan la capacidad disponible",
                    booking_ids: [5]
                }
            ]
        });

        // Las solicitudes deben mantenerse pendientes
        expect(bookingRepository.rejectBookingsByTripId)
            .not.toHaveBeenCalled();
    });



    // ---------------------- CONFIRMACIÓN DEL RECHAZO -------------------- //

    it("debe solicitar confirmación y permitir completar posteriormente la edición", async () => {

        // Simular dos solicitudes pendientes
        vi.mocked(bookingRepository.getPendingBookingsByTripId)
            .mockResolvedValue([
                { id: 5, volume_l: 500, weight_g: 200000 },
                { id: 6, volume_l: 750, weight_g: 300000 }
            ]);

        vi.mocked(bookingRepository.rejectBookingsByTripId)
            .mockResolvedValue(2);

        const updateBody = {
            pickup_point: "Nuevo almacén"
        };

        // PRIMERA PETICIÓN: solicitar la edición
        const firstResponse = await request(app)
            .patch(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send(updateBody);

        // Comprobar que se solicita confirmación
        expect(firstResponse.status).toBe(409);

        expect(firstResponse.body).toMatchObject({
            requires_confirmation: true,
            code: "PENDING_BOOKINGS_WILL_BE_REJECTED",
            booking_ids: [5, 6]
        });

        // Todavía no debe haberse modificado nada
        expect(updateTripInRepository).not.toHaveBeenCalled();

        expect(bookingRepository.rejectBookingsByTripId)
            .not.toHaveBeenCalled();


        // SEGUNDA PETICIÓN: aceptar el rechazo de las solicitudes
        const secondResponse = await request(app)
            .patch(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send({
                ...updateBody,
                confirm_pending_rejection_ids:
                    firstResponse.body.booking_ids
            });

        // Comprobar que se ha completado la edición
        expect(secondResponse.status).toBe(200);

        expect(secondResponse.body).toMatchObject({
            data: {
                id: tripId,
                pickup_point: "Nuevo almacén"
            },
            warnings: []
        });

        // Comprobar que ambas operaciones reciben la transacción
        expect(bookingRepository.rejectBookingsByTripId)
            .toHaveBeenCalledWith(
                tripId,
                ["pending"],
                transaction
            );

        expect(updateTripInRepository).toHaveBeenCalledWith(
            trip,
            updateBody,
            transaction
        );

        // Comprobar que solo se modifica el viaje tras la confirmación
        expect(updateTripInRepository).toHaveBeenCalledTimes(1);

        // Cada petición ejecuta su propia transacción
        expect(connection.transaction).toHaveBeenCalledTimes(2);
    });

});


// ---------------------- TESTS DE CANCELACIÓN DE VIAJES -------------------- //

describe("Ruta de cancelación de viajes", () => {

    const tripId = 100;
    const url = `/trips/${tripId}/cancel`;

    const cancelDescription = "Avería en el vehículo";

    const validCancelBody = {
        cancel_description: cancelDescription
    };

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

        // Simular un transportista autenticado y verificado
        mockAuthenticatedUser("carrier", "verified");

        // Crear una instancia independiente del viaje para cada test
        trip = Trip.build({
            ...createdTrip.get({ plain: true })
        });

        // Simular la transacción sin realizar conexiones a la BD
        vi.spyOn(connection, "transaction")
            .mockImplementation(
                executeTransaction as typeof connection.transaction
            );

        // Simular la recuperación y bloqueo del viaje
        vi.mocked(findTripByIdForUpdate)
            .mockResolvedValue(trip);

        // Simular el rechazo de dos reservas
        vi.mocked(bookingRepository.rejectBookingsByTripId)
            .mockResolvedValue(2);

        // Simular la actualización del estado y motivo del viaje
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



    // ---------------------- AUTENTICACIÓN -------------------- //

    it("debe devolver 401 si no se proporciona un token", async () => {

        const response = await request(app)
            .post(url);

        expect(response.status).toBe(401);

        expect(response.body).toEqual({
            error: "No estás autenticado"
        });

        // Comprobar que no se ha iniciado ninguna operación
        expect(findUserAuthDataById).not.toHaveBeenCalled();
        expect(connection.transaction).not.toHaveBeenCalled();
    });


    it("debe comprobar la autenticación antes de validar el identificador", async () => {

        const response = await request(app)
            .post("/trips/abc/cancel");

        expect(response.status).toBe(401);

        expect(connection.transaction).not.toHaveBeenCalled();
    });


    it("debe devolver 401 si el usuario del token no existe", async () => {

        vi.mocked(findUserAuthDataById)
            .mockResolvedValue(null);

        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`);

        expect(response.status).toBe(401);

        expect(response.body).toEqual({
            error: "Usuario no encontrado"
        });

        expect(connection.transaction).not.toHaveBeenCalled();
    });



    // ---------------------- PERMISOS -------------------- //

    it.each(["client", "admin"] as const)(
        "debe devolver 403 si el usuario tiene el rol %s",
        async (role) => {

            // Simular un usuario con un rol no permitido
            mockAuthenticatedUser(role, null);

            const response = await request(app)
                .post(url)
                .set("Cookie", `token=${createTestToken(carrierId)}`);

            expect(response.status).toBe(403);

            expect(response.body).toEqual({
                error: "No tienes permisos para acceder a este recurso"
            });

            // El middleware debe impedir la ejecución del servicio
            expect(connection.transaction).not.toHaveBeenCalled();
            expect(findTripByIdForUpdate).not.toHaveBeenCalled();
        }
    );


    it.each(["pending", "rejected"] as const)(
        "debe devolver 403 si la verificación está en estado %s",
        async (verificationStatus) => {

            mockAuthenticatedUser("carrier", verificationStatus);

            const response = await request(app)
                .post(url)
                .set("Cookie", `token=${createTestToken(carrierId)}`);

            expect(response.status).toBe(403);

            expect(response.body).toEqual({
                error: "Tu cuenta todavía no está verificada"
            });

            expect(connection.transaction).not.toHaveBeenCalled();
        }
    );


    it("debe comprobar los permisos antes de validar el identificador", async () => {

        mockAuthenticatedUser("client", null);

        const response = await request(app)
            .post("/trips/abc/cancel")
            .set("Cookie", `token=${createTestToken(carrierId)}`);

        // Debe responder con un error de permisos, no de validación
        expect(response.status).toBe(403);

        expect(connection.transaction).not.toHaveBeenCalled();
    });



    // ---------------------- VALIDACIONES -------------------- //

    it.each(["abc", "0", "-1", "2.5", "2147483648"])(
        "debe devolver 400 ante un identificador inválido: %s",
        async (id) => {

            const response = await request(app)
                .post(`/trips/${id}/cancel`)
                .set("Cookie", `token=${createTestToken(carrierId)}`)
                .send(validCancelBody);

            expect(response.status).toBe(400);

            expect(response.body).toEqual({
                error: "El identificador del viaje debe ser un entero positivo válido"
            });

            // Comprobar que no se ha ejecutado el servicio
            expect(connection.transaction).not.toHaveBeenCalled();
            expect(updateTripStatus).not.toHaveBeenCalled();
        }
    );

    // ---------------------- MOTIVO DE CANCELACIÓN -------------------- //

    it("debe devolver 400 si no se proporciona un motivo de cancelación", async () => {
    
        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send({});
    
        expect(response.status).toBe(400);
    
        expect(response.body).toEqual({
            error: "El motivo de la cancelación debe ser un texto"
        });
    
        // Comprobar que no se ejecuta el servicio
        expect(connection.transaction).not.toHaveBeenCalled();
        expect(findTripByIdForUpdate).not.toHaveBeenCalled();
    
        expect(bookingRepository.rejectBookingsByTripId)
            .not.toHaveBeenCalled();
    
        expect(updateTripStatus).not.toHaveBeenCalled();
    });
    
    
    it.each([
        { value: null },
        { value: 123 },
        { value: true },
        { value: ["Avería en el vehículo"] }
    ])(
            "debe devolver 400 si el motivo no es un texto: $value",
            async ({ value }) => {
        
            const response = await request(app)
                .post(url)
                .set("Cookie", `token=${createTestToken(carrierId)}`)
                .send({
                        cancel_description: value
                    });
            
                expect(response.status).toBe(400);
            
            expect(response.body).toEqual({
                    error: "El motivo de la cancelación debe ser un texto"
                });
        
            // Comprobar que no se inicia ninguna operación
                expect(connection.transaction).not.toHaveBeenCalled();
                expect(findTripByIdForUpdate).not.toHaveBeenCalled();
        
                expect(bookingRepository.rejectBookingsByTripId)
                    .not.toHaveBeenCalled();
        
            expect(updateTripStatus).not.toHaveBeenCalled();
        }
    );
    
    
    it.each([
        "",
        "   ",
        "\t\n"
    ])(
            "debe devolver 400 si el motivo está vacío o solo contiene espacios",
            async (value) => {
        
            const response = await request(app)
                .post(url)
                .set("Cookie", `token=${createTestToken(carrierId)}`)
                .send({
                        cancel_description: value
                    });
            
                expect(response.status).toBe(400);
            
            expect(response.body).toEqual({
                    error: "Debes introducir un motivo de la cancelación"
                });
        
                expect(connection.transaction).not.toHaveBeenCalled();
                expect(findTripByIdForUpdate).not.toHaveBeenCalled();
        
                expect(bookingRepository.rejectBookingsByTripId)
                    .not.toHaveBeenCalled();
        
            expect(updateTripStatus).not.toHaveBeenCalled();
        }
    );
    
    
    it("debe cancelar el viaje almacenando el motivo normalizado", async () => {
    
        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send({
                    cancel_description: "   Avería en el vehículo   "
                });
        
            expect(response.status).toBe(200);
        
            expect(response.body.data.status).toBe("cancelled");
        
            expect(response.body.data.cancel_description)
                .toBe(cancelDescription);
        
        // Comprobar que se utiliza el motivo normalizado
        expect(updateTripStatus).toHaveBeenCalledWith(
            trip,
            "cancelled",
            transaction,
            cancelDescription
        );
    });



    // ---------------------- REGLAS DE NEGOCIO -------------------- //

    it("debe devolver 404 si el viaje no existe", async () => {

        vi.mocked(findTripByIdForUpdate)
            .mockResolvedValue(null);

        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send(validCancelBody);

        expect(response.status).toBe(404);

        expect(response.body).toEqual({
            error: "El viaje no existe"
        });

        // Comprobar que no se modifican viajes ni reservas
        expect(updateTripStatus).not.toHaveBeenCalled();

        expect(bookingRepository.rejectBookingsByTripId)
            .not.toHaveBeenCalled();
    });


    it("debe impedir cancelar un viaje de otro transportista", async () => {

        trip.carrier_id = 99;

        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send(validCancelBody);

        expect(response.status).toBe(403);

        expect(response.body).toEqual({
            error: "Solo puedes gestionar tus propios viajes"
        });

        expect(updateTripStatus).not.toHaveBeenCalled();

        expect(bookingRepository.rejectBookingsByTripId)
            .not.toHaveBeenCalled();
    });


    it.each(["in_transit", "completed", "cancelled"] as const)(
        "debe impedir cancelar un viaje en estado %s",
        async (status) => {

            trip.status = status;

            const response = await request(app)
                .post(url)
                .set("Cookie", `token=${createTestToken(carrierId)}`)
                .send(validCancelBody);

            expect(response.status).toBe(409);

            expect(response.body).toEqual({
                error: "Solo se pueden cancelar viajes publicados"
            });

            expect(updateTripStatus).not.toHaveBeenCalled();

            expect(bookingRepository.rejectBookingsByTripId)
                .not.toHaveBeenCalled();
        }
    );


    it("debe permitir cancelar un viaje publicado cuya salida ya ha pasado", async () => {

        // Simular un viaje que todavía no ha comenzado
        // aunque su fecha prevista de salida ya haya pasado
        trip.departure_at = new Date(Date.now() - 60 * 60 * 1000);

        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send(validCancelBody);

        expect(response.status).toBe(200);

        expect(response.body.data.status).toBe("cancelled");

        expect(updateTripStatus).toHaveBeenCalledTimes(1);
    });



    // ---------------------- CANCELACIÓN CORRECTA -------------------- //

    it("debe cancelar un viaje utilizando la cookie de autenticación", async () => {

        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send(validCancelBody);

        expect(response.status).toBe(200);

        expect(response.body).toMatchObject({
            data: {
                id: tripId,
                carrier_id: carrierId,
                status: "cancelled",
                cancel_description: cancelDescription
            }
        });

        // Comprobar que solo se inicia una transacción
        expect(connection.transaction).toHaveBeenCalledTimes(1);

        // Comprobar que se recupera y bloquea el viaje
        expect(findTripByIdForUpdate).toHaveBeenCalledWith(
            tripId,
            transaction
        );

        // Comprobar que se rechazan las reservas correspondientes
        expect(bookingRepository.rejectBookingsByTripId)
            .toHaveBeenCalledWith(
                tripId,
                ["pending", "confirmed"],
                transaction
            );

        // Comprobar que se actualiza el estado del viaje
        // utilizando la misma transacción
        expect(updateTripStatus).toHaveBeenCalledWith(
            trip,
            "cancelled",
            transaction,
            cancelDescription
        );

        // Comprobar que no se vuelven a consultar los datos del usuario
        expect(findUserAuthDataById).toHaveBeenCalledTimes(1);
        expect(findTripPublisherById).not.toHaveBeenCalled();
    });


    it("debe cancelar un viaje utilizando un token Bearer", async () => {

        const response = await request(app)
            .post(url)
            .set("Authorization", `Bearer ${createTestToken(carrierId)}`)
            .send(validCancelBody);

        expect(response.status).toBe(200);

        expect(response.body.data.status).toBe("cancelled");

        expect(updateTripStatus).toHaveBeenCalledTimes(1);
    });

});

// ---------------------- TESTS DE INICIO DE VIAJES -------------------- //

describe("Ruta de inicio de viajes", () => {

    const tripId = 100;
    const url = `/trips/${tripId}/start`;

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

        // Simular un transportista autenticado y verificado
        mockAuthenticatedUser("carrier", "verified");

        // Crear una instancia independiente del viaje para cada test
        trip = Trip.build({
            ...createdTrip.get({ plain: true })
        });

        // Simular la transacción sin realizar conexiones a la BD
        vi.spyOn(connection, "transaction")
            .mockImplementation(
                executeTransaction as typeof connection.transaction
            );

        // Simular la recuperación y bloqueo del viaje
        vi.mocked(findTripByIdForUpdate)
            .mockResolvedValue(trip);

        // Simular la actualización de dos reservas asociadas
        vi.mocked(bookingRepository.startTripBookings)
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



    // ---------------------- AUTENTICACIÓN -------------------- //

    it("debe devolver 401 si no se proporciona un token", async () => {

        const response = await request(app)
            .post(url);

        expect(response.status).toBe(401);

        expect(response.body).toEqual({
            error: "No estás autenticado"
        });

        // Comprobar que no se ha iniciado ninguna operación
        expect(findUserAuthDataById).not.toHaveBeenCalled();
        expect(connection.transaction).not.toHaveBeenCalled();
    });


    it("debe comprobar la autenticación antes de validar el identificador", async () => {

        const response = await request(app)
            .post("/trips/abc/start");

        expect(response.status).toBe(401);

        expect(connection.transaction).not.toHaveBeenCalled();
    });


    it("debe devolver 401 si el usuario del token no existe", async () => {

        vi.mocked(findUserAuthDataById)
            .mockResolvedValue(null);

        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`);

        expect(response.status).toBe(401);

        expect(response.body).toEqual({
            error: "Usuario no encontrado"
        });

        expect(connection.transaction).not.toHaveBeenCalled();
    });



    // ---------------------- PERMISOS -------------------- //

    it.each(["client", "admin"] as const)(
        "debe devolver 403 si el usuario tiene el rol %s",
        async (role) => {

            // Simular un usuario con un rol no permitido
            mockAuthenticatedUser(role, null);

            const response = await request(app)
                .post(url)
                .set("Cookie", `token=${createTestToken(carrierId)}`);

            expect(response.status).toBe(403);

            expect(response.body).toEqual({
                error: "No tienes permisos para acceder a este recurso"
            });

            // El middleware debe impedir la ejecución del servicio
            expect(connection.transaction).not.toHaveBeenCalled();
            expect(findTripByIdForUpdate).not.toHaveBeenCalled();
        }
    );


    it.each(["pending", "rejected"] as const)(
        "debe devolver 403 si la verificación está en estado %s",
        async (verificationStatus) => {

            mockAuthenticatedUser("carrier", verificationStatus);

            const response = await request(app)
                .post(url)
                .set("Cookie", `token=${createTestToken(carrierId)}`);

            expect(response.status).toBe(403);

            expect(response.body).toEqual({
                error: "Tu cuenta todavía no está verificada"
            });

            expect(connection.transaction).not.toHaveBeenCalled();
        }
    );


    it("debe comprobar los permisos antes de validar el identificador", async () => {

        mockAuthenticatedUser("client", null);

        const response = await request(app)
            .post("/trips/abc/start")
            .set("Cookie", `token=${createTestToken(carrierId)}`);

        // Debe responder con un error de permisos, no de validación
        expect(response.status).toBe(403);

        expect(connection.transaction).not.toHaveBeenCalled();
    });



    // ---------------------- VALIDACIONES -------------------- //

    it.each(["abc", "0", "-1", "2.5", "2147483648"])(
        "debe devolver 400 ante un identificador inválido: %s",
        async (id) => {

            const response = await request(app)
                .post(`/trips/${id}/start`)
                .set("Cookie", `token=${createTestToken(carrierId)}`);

            expect(response.status).toBe(400);

            expect(response.body).toEqual({
                error: "El identificador del viaje debe ser un entero positivo válido"
            });

            // Comprobar que no se ha ejecutado el servicio
            expect(connection.transaction).not.toHaveBeenCalled();
            expect(updateTripStatus).not.toHaveBeenCalled();
        }
    );



    // ---------------------- REGLAS DE NEGOCIO -------------------- //

    it("debe devolver 404 si el viaje no existe", async () => {

        vi.mocked(findTripByIdForUpdate)
            .mockResolvedValue(null);

        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`);

        expect(response.status).toBe(404);

        expect(response.body).toEqual({
            error: "El viaje no existe"
        });

        // Comprobar que no se modifican viajes ni reservas
        expect(updateTripStatus).not.toHaveBeenCalled();

        expect(bookingRepository.startTripBookings)
            .not.toHaveBeenCalled();
    });


    it("debe impedir iniciar un viaje de otro transportista", async () => {

        trip.carrier_id = 99;

        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`);

        expect(response.status).toBe(403);

        expect(response.body).toEqual({
            error: "Solo puedes gestionar tus propios viajes"
        });

        expect(updateTripStatus).not.toHaveBeenCalled();

        expect(bookingRepository.startTripBookings)
            .not.toHaveBeenCalled();
    });


    it.each(["in_transit", "completed", "cancelled"] as const)(
        "debe impedir iniciar un viaje en estado %s",
        async (status) => {

            trip.status = status;

            const response = await request(app)
                .post(url)
                .set("Cookie", `token=${createTestToken(carrierId)}`);

            expect(response.status).toBe(409);

            expect(response.body).toEqual({
                error: "Solo se pueden iniciar viajes publicados"
            });

            expect(updateTripStatus).not.toHaveBeenCalled();

            expect(bookingRepository.startTripBookings)
                .not.toHaveBeenCalled();
        }
    );



    // ---------------------- FECHAS DEL VIAJE -------------------- //

    it("debe permitir iniciar un viaje antes de la hora prevista de salida", async () => {

        // Simular una salida prevista dentro de dos horas
        trip.departure_at = new Date(
            Date.now() + 2 * 60 * 60 * 1000
        );

        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`);

        expect(response.status).toBe(200);

        expect(response.body.data.status).toBe("in_transit");

        // Comprobar que se conserva la fecha prevista
        expect(response.body.data.departure_at)
            .toBe(trip.departure_at.toISOString());

        expect(updateTripStatus).toHaveBeenCalledTimes(1);
    });


    it("debe permitir iniciar un viaje después de la hora prevista de salida", async () => {

        // Simular que la hora prevista de salida ya ha pasado
        trip.departure_at = new Date(
            Date.now() - 60 * 60 * 1000
        );

        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`);

        expect(response.status).toBe(200);

        expect(response.body.data.status).toBe("in_transit");

        expect(response.body.data.departure_at)
            .toBe(trip.departure_at.toISOString());

        expect(updateTripStatus).toHaveBeenCalledTimes(1);
    });



    // ---------------------- INICIO CORRECTO -------------------- //

    it("debe iniciar un viaje utilizando la cookie de autenticación", async () => {

        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`);

        expect(response.status).toBe(200);

        expect(response.body).toMatchObject({
            data: {
                id: tripId,
                carrier_id: carrierId,
                status: "in_transit"
            }
        });

        // Comprobar que solo se inicia una transacción
        expect(connection.transaction).toHaveBeenCalledTimes(1);

        // Comprobar que se recupera y bloquea el viaje
        expect(findTripByIdForUpdate).toHaveBeenCalledWith(
            tripId,
            transaction
        );

        // Comprobar que se delega la actualización de las reservas
        expect(bookingRepository.startTripBookings)
            .toHaveBeenCalledTimes(1);

        expect(bookingRepository.startTripBookings)
            .toHaveBeenCalledWith(
                tripId,
                transaction
            );

        // Comprobar que se actualiza el viaje
        // utilizando la misma transacción
        expect(updateTripStatus).toHaveBeenCalledTimes(1);

        expect(updateTripStatus).toHaveBeenCalledWith(
            trip,
            "in_transit",
            transaction
        );

        // Comprobar que no se duplica la lógica de rechazo
        expect(bookingRepository.rejectBookingsByTripId)
            .not.toHaveBeenCalled();

        // Comprobar que no se consultan nuevamente los datos del usuario
        expect(findUserAuthDataById).toHaveBeenCalledTimes(1);
        expect(findTripPublisherById).not.toHaveBeenCalled();
    });


    it("debe iniciar un viaje utilizando un token Bearer", async () => {

        const response = await request(app)
            .post(url)
            .set("Authorization", `Bearer ${createTestToken(carrierId)}`);

        expect(response.status).toBe(200);

        expect(response.body.data.status).toBe("in_transit");

        expect(updateTripStatus).toHaveBeenCalledTimes(1);
    });

});


// ---------------------- FINALIZACIÓN DE VIAJES -------------------- //

describe("Ruta de finalización de viajes", () => {

    const tripId = 100;
    const url = `/trips/${tripId}/complete`;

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

        // Simular un transportista verificado
        mockAuthenticatedUser("carrier", "verified");

        // Crear una instancia independiente del viaje para cada test
        trip = Trip.build({
            ...createdTrip.get({ plain: true }),
            status: "in_transit"
        });

        // Simular la transacción sin realizar conexiones a la BD
        vi.spyOn(connection, "transaction")
            .mockImplementation(
                executeTransaction as typeof connection.transaction
            );

        // Simular la recuperación y bloqueo del viaje
        vi.mocked(findTripByIdForUpdate)
            .mockResolvedValue(trip);

        // Simular la finalización de las reservas
        vi.mocked(bookingRepository.completeTripBookings)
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



    // ---------------------- AUTENTICACIÓN -------------------- //

    it("debe devolver 401 si no se proporciona un token", async () => {

        const response = await request(app)
            .post(url);

        expect(response.status).toBe(401);

        expect(findUserAuthDataById).not.toHaveBeenCalled();
        expect(findTripByIdForUpdate).not.toHaveBeenCalled();
        expect(connection.transaction).not.toHaveBeenCalled();
    });


    it("debe comprobar la autenticación antes de validar el identificador", async () => {

        const response = await request(app)
            .post("/trips/abc/complete");

        expect(response.status).toBe(401);

        expect(findTripByIdForUpdate).not.toHaveBeenCalled();
    });


    it("debe devolver 401 si el usuario del token no existe", async () => {

        vi.mocked(findUserAuthDataById)
            .mockResolvedValue(null);

        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`);

        expect(response.status).toBe(401);

        expect(findTripByIdForUpdate).not.toHaveBeenCalled();
    });



    // ---------------------- PERMISOS -------------------- //

    it.each(["client", "admin"] as const)(
        "debe devolver 403 si el usuario tiene el rol %s",
        async (role) => {

            mockAuthenticatedUser(role, null);

            const response = await request(app)
                .post(url)
                .set("Cookie", `token=${createTestToken(carrierId)}`);

            expect(response.status).toBe(403);

            expect(response.body).toEqual({
                error: "No tienes permisos para acceder a este recurso"
            });

            expect(findTripByIdForUpdate).not.toHaveBeenCalled();
            expect(connection.transaction).not.toHaveBeenCalled();
        }
    );


    it.each(["pending", "rejected"] as const)(
        "debe devolver 403 si la verificación del transportista es %s",
        async (verificationStatus) => {

            mockAuthenticatedUser("carrier", verificationStatus);

            const response = await request(app)
                .post(url)
                .set("Cookie", `token=${createTestToken(carrierId)}`);

            expect(response.status).toBe(403);

            expect(response.body).toEqual({
                error: "Tu cuenta todavía no está verificada"
            });

            expect(findTripByIdForUpdate).not.toHaveBeenCalled();
            expect(connection.transaction).not.toHaveBeenCalled();
        }
    );


    it("debe comprobar los permisos antes de validar el identificador", async () => {

        mockAuthenticatedUser("client", null);

        const response = await request(app)
            .post("/trips/abc/complete")
            .set("Cookie", `token=${createTestToken(carrierId)}`);

        expect(response.status).toBe(403);

        expect(findTripByIdForUpdate).not.toHaveBeenCalled();
    });



    // ---------------------- VALIDACIÓN -------------------- //

    it.each([
        "abc",
        "0",
        "-1",
        "2.5",
        "2147483648"
    ])(
        "debe devolver 400 si el identificador del viaje es inválido: %s",
        async (invalidId) => {

            const response = await request(app)
                .post(`/trips/${invalidId}/complete`)
                .set("Cookie", `token=${createTestToken(carrierId)}`);

            expect(response.status).toBe(400);

            expect(response.body).toEqual({
                error: "El identificador del viaje debe ser un entero positivo válido"
            });

            expect(findTripByIdForUpdate).not.toHaveBeenCalled();
            expect(connection.transaction).not.toHaveBeenCalled();
        }
    );



    // ---------------------- EXISTENCIA Y PROPIEDAD -------------------- //

    it("debe devolver 404 si el viaje no existe", async () => {

        vi.mocked(findTripByIdForUpdate)
            .mockResolvedValue(null);

        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`);

        expect(response.status).toBe(404);

        expect(response.body).toEqual({
            error: "El viaje no existe"
        });

        expect(bookingRepository.completeTripBookings)
            .not.toHaveBeenCalled();

        expect(updateTripStatus).not.toHaveBeenCalled();
    });


    it("debe devolver 403 si el viaje pertenece a otro transportista", async () => {

        trip.carrier_id = 99;

        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`);

        expect(response.status).toBe(403);

        expect(response.body).toEqual({
            error: "Solo puedes gestionar tus propios viajes"
        });

        expect(bookingRepository.completeTripBookings)
            .not.toHaveBeenCalled();

        expect(updateTripStatus).not.toHaveBeenCalled();
    });



    // ---------------------- ESTADOS DEL VIAJE -------------------- //

    it.each([
        "published",
        "completed",
        "cancelled"
    ] as const)(
        "debe devolver 409 si el viaje se encuentra en estado %s",
        async (status) => {

            trip.status = status;

            const response = await request(app)
                .post(url)
                .set("Cookie", `token=${createTestToken(carrierId)}`);

            expect(response.status).toBe(409);

            expect(response.body).toEqual({
                error: "Solo se pueden finalizar viajes en tránsito"
            });

            expect(bookingRepository.completeTripBookings)
                .not.toHaveBeenCalled();

            expect(updateTripStatus).not.toHaveBeenCalled();
        }
    );



    // ---------------------- FECHAS DEL VIAJE -------------------- //

    it("debe permitir finalizar un viaje antes de la llegada prevista", async () => {

        const now = Date.now();

        trip.departure_at = new Date(now - 60 * 60 * 1000);
        trip.arrival_at = new Date(now + 60 * 60 * 1000);

        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`);

        expect(response.status).toBe(200);

        expect(response.body.data.status).toBe("completed");

        // Comprobar que se mantienen las fechas originales
        expect(response.body.data.departure_at)
            .toBe(trip.departure_at.toISOString());

        expect(response.body.data.arrival_at)
            .toBe(trip.arrival_at.toISOString());
    });


    it("debe permitir finalizar un viaje después de la llegada prevista", async () => {

        const now = Date.now();

        trip.departure_at = new Date(now - 2 * 60 * 60 * 1000);
        trip.arrival_at = new Date(now - 60 * 60 * 1000);

        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`);

        expect(response.status).toBe(200);

        expect(response.body.data.status).toBe("completed");

        // Comprobar que se mantienen las fechas originales
        expect(response.body.data.departure_at)
            .toBe(trip.departure_at.toISOString());

        expect(response.body.data.arrival_at)
            .toBe(trip.arrival_at.toISOString());
    });



    // ---------------------- FINALIZACIÓN CORRECTA -------------------- //

    it("debe finalizar correctamente un viaje autenticado mediante cookie", async () => {

        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`);

        expect(response.status).toBe(200);

        expect(response.body).toMatchObject({
            data: {
                id: tripId,
                carrier_id: carrierId,
                status: "completed"
            }
        });

        // Comprobar que se inicia una única transacción
        expect(connection.transaction).toHaveBeenCalledTimes(1);

        // Comprobar que se recupera y bloquea el viaje
        expect(findTripByIdForUpdate)
            .toHaveBeenCalledWith(tripId, transaction);

        // Comprobar que ambas actualizaciones reciben la misma transacción
        expect(bookingRepository.completeTripBookings)
            .toHaveBeenCalledWith(tripId, transaction);

        expect(updateTripStatus)
            .toHaveBeenCalledWith(trip, "completed", transaction);

        // Comprobar que no se consultan nuevamente los datos del usuario
        expect(findUserAuthDataById).toHaveBeenCalledTimes(1);

        expect(findTripPublisherById).not.toHaveBeenCalled();
    });


    it("debe finalizar correctamente un viaje autenticado mediante Bearer token", async () => {

        const response = await request(app)
            .post(url)
            .set(
                "Authorization",
                `Bearer ${createTestToken(carrierId)}`
            );

        expect(response.status).toBe(200);

        expect(response.body.data.status).toBe("completed");

        expect(bookingRepository.completeTripBookings)
            .toHaveBeenCalledWith(tripId, transaction);

        expect(updateTripStatus)
            .toHaveBeenCalledWith(trip, "completed", transaction);

        expect(findTripPublisherById).not.toHaveBeenCalled();
    });

});