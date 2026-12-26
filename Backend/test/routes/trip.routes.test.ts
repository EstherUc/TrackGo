import { describe, it, expect, vi, beforeEach } from "vitest";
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
    findMyTrips
} from "../../src/repositories/trip.repository.ts";

import { User, Trip } from "../../src/models/models.ts";

import type {
    UserRole,
    VerificationStatus
} from "../../src/models/user.model.ts";

import type { CreateTripBody } from "../../src/types/trip.types.ts";
import { env } from "../../src/config/env.ts";



// ---------------------- MOCKS -------------------- //

// Simular las consultas del repositorio de autenticación
vi.mock("../../src/repositories/auth.repository.ts", () => ({
    findUserAuthDataById: vi.fn()
}));


// Simular las consultas del repositorio de viajes
vi.mock("../../src/repositories/trip.repository.ts", () => ({
    createTrip: vi.fn(),
    findTripPublisherById: vi.fn()
}));


// Simular las consultas del repositorio de viajes
vi.mock("../../src/repositories/trip.repository.ts", () => ({
    createTrip: vi.fn(),
    findTripPublisherById: vi.fn(),
    findMyTrips: vi.fn()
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