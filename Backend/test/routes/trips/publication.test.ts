import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

import { findUserAuthDataById } from "../../../src/repositories/auth.repository.ts";
import { createTrip } from "../../../src/repositories/trip.repository.ts";

import {
    app,
    carrierId,
    createTestToken,
    mockAuthenticatedUser,
    validTripBody,
    createdTrip
} from "./helpers.ts";


// ---------------------- MOCKS -------------------- //

vi.mock("../../../src/repositories/auth.repository.ts", () => ({
    findUserAuthDataById: vi.fn()
}));

vi.mock("../../../src/repositories/trip.repository.ts", async () =>
    (await import("./mocks.ts")).mockTripRepository()
);

vi.mock("../../../src/repositories/booking.repository.ts", async () =>
    (await import("./mocks.ts")).mockBookingRepository()
);


// ---------------------- TESTS DE RUTA -------------------- //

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
            expect(response.body).toEqual({
                error: "No tienes permisos para acceder a este recurso"
            });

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
            expect(response.body).toEqual({
                error: "Tu cuenta todavía no está verificada"
            });

            expect(createTrip).not.toHaveBeenCalled();
        }
    );


    it("debe comprobar el rol antes de validar la petición", async () => {

        mockAuthenticatedUser("client", null);

        const response = await request(app)
            .post("/trips")
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send({});

        expect(response.status).toBe(403);
        expect(response.body).toEqual({
            error: "No tienes permisos para acceder a este recurso"
        });

        expect(createTrip).not.toHaveBeenCalled();
    });


    it("debe comprobar la verificación antes de validar la petición", async () => {

        mockAuthenticatedUser("carrier", "pending");

        const response = await request(app)
            .post("/trips")
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send({});

        expect(response.status).toBe(403);
        expect(response.body).toEqual({
            error: "Tu cuenta todavía no está verificada"
        });

        expect(createTrip).not.toHaveBeenCalled();
    });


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
        expect(findUserAuthDataById).toHaveBeenCalledTimes(1);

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
        expect(findUserAuthDataById).toHaveBeenCalledTimes(1);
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
        expect(findUserAuthDataById).toHaveBeenCalledTimes(1);
    });

});
