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
    findTripPublisherById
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