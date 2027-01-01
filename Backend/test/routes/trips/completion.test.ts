import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import request from "supertest";

import type { Transaction } from "sequelize";
import type { Trip } from "../../../src/models/models.ts";

import { findUserAuthDataById } from "../../../src/repositories/auth.repository.ts";
import {
    findTripByIdForUpdate,
    updateTripStatus
} from "../../../src/repositories/trip.repository.ts";
import bookingRepository from "../../../src/repositories/booking.repository.ts";
import connection from "../../../src/config/db.ts";

import {
    app,
    carrierId,
    createTestToken,
    mockAuthenticatedUser,
    tripId,
    mockTripForUpdate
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

describe("Ruta de finalización de viajes", () => {

    const url = `/trips/${tripId}/complete`;

    // Simular una transacción de Sequelize
    const transaction = {} as Transaction;

    let trip: Trip;


    beforeEach(() => {

        vi.resetAllMocks();

        // Simular un transportista verificado
        mockAuthenticatedUser("carrier", "verified");

        // Preparar el viaje, la transacción y las operaciones de actualización.
        trip = mockTripForUpdate(transaction, "in_transit");

        // Simular la finalización de las reservas
        vi.mocked(bookingRepository.completeTripBookings)
            .mockResolvedValue(2);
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


    it("debe comprobar la verificación antes de validar la petición", async () => {

        mockAuthenticatedUser("carrier", "pending");

        const response = await request(app)
            .post("/trips/abc/complete")
            .set("Cookie", `token=${createTestToken(carrierId)}`);

        expect(response.status).toBe(403);
        expect(response.body).toEqual({
            error: "Tu cuenta todavía no está verificada"
        });

        expect(connection.transaction).not.toHaveBeenCalled();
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
            .toHaveBeenCalledWith(trip, { status: "completed" }, transaction);

        // Comprobar que no se consultan nuevamente los datos del usuario
        expect(findUserAuthDataById).toHaveBeenCalledTimes(1);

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
            .toHaveBeenCalledWith(trip, { status: "completed" }, transaction);
        expect(findUserAuthDataById).toHaveBeenCalledTimes(1);

    });

});
