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

describe("Ruta de cancelación de viajes", () => {

    const url = `/trips/${tripId}/cancel`;

    const cancelDescription = "Avería en el vehículo";

    const validCancelBody = {
        cancel_description: cancelDescription
    };

    // Simular una transacción de Sequelize
    const transaction = {} as Transaction;

    let trip: Trip;


    beforeEach(() => {

        vi.resetAllMocks();

        // Simular un transportista autenticado y verificado
        mockAuthenticatedUser("carrier", "verified");

        // Preparar el viaje, la transacción y las operaciones de actualización.
        trip = mockTripForUpdate(transaction);

        // Simular el rechazo de dos reservas
        vi.mocked(bookingRepository.rejectBookingsByTripId)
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
                .set("Cookie", `token=${createTestToken(carrierId)}`)
                .send(validCancelBody);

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
                .set("Cookie", `token=${createTestToken(carrierId)}`)
                .send(validCancelBody);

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


    it("debe comprobar la verificación antes de validar la petición", async () => {

        mockAuthenticatedUser("carrier", "pending");

        const response = await request(app)
            .post("/trips/abc/cancel")
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send({});

        expect(response.status).toBe(403);
        expect(response.body).toEqual({
            error: "Tu cuenta todavía no está verificada"
        });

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

        expect(connection.transaction).not.toHaveBeenCalled();
        expect(findTripByIdForUpdate).not.toHaveBeenCalled();
        expect(bookingRepository.rejectBookingsByTripId).not.toHaveBeenCalled();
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
                .send({ cancel_description: value });

            expect(response.status).toBe(400);
            expect(response.body).toEqual({
                error: "El motivo de la cancelación debe ser un texto"
            });

            expect(connection.transaction).not.toHaveBeenCalled();
            expect(findTripByIdForUpdate).not.toHaveBeenCalled();
            expect(bookingRepository.rejectBookingsByTripId).not.toHaveBeenCalled();
            expect(updateTripStatus).not.toHaveBeenCalled();
        }
    );


    it.each(["", "   ", "\t\n"])(
        "debe devolver 400 si el motivo está vacío o solo contiene espacios: %j",
        async (value) => {

            const response = await request(app)
                .post(url)
                .set("Cookie", `token=${createTestToken(carrierId)}`)
                .send({ cancel_description: value });

            expect(response.status).toBe(400);
            expect(response.body).toEqual({
                error: "Debes introducir un motivo de la cancelación"
            });

            expect(connection.transaction).not.toHaveBeenCalled();
            expect(findTripByIdForUpdate).not.toHaveBeenCalled();
            expect(bookingRepository.rejectBookingsByTripId).not.toHaveBeenCalled();
            expect(updateTripStatus).not.toHaveBeenCalled();
        }
    );


    it("debe cancelar el viaje almacenando el motivo normalizado", async () => {

        const response = await request(app)
            .post(url)
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send({ cancel_description: "   Avería en el vehículo   " });

        expect(response.status).toBe(200);
        expect(response.body.data.status).toBe("cancelled");
        expect(response.body.data.cancel_description).toBe(cancelDescription);

        expect(updateTripStatus).toHaveBeenCalledWith(
            trip,
            { status: "cancelled", cancel_description: cancelDescription },
            transaction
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
            { status: "cancelled", cancel_description: cancelDescription },
            transaction
        );

        // Comprobar que no se vuelven a consultar los datos del usuario
        expect(findUserAuthDataById).toHaveBeenCalledTimes(1);

    });


    it("debe cancelar un viaje utilizando un token Bearer", async () => {

        const response = await request(app)
            .post(url)
            .set("Authorization", `Bearer ${createTestToken(carrierId)}`)
            .send(validCancelBody);

        expect(response.status).toBe(200);

        expect(response.body.data.status).toBe("cancelled");

        expect(updateTripStatus).toHaveBeenCalledTimes(1);
        expect(findUserAuthDataById).toHaveBeenCalledTimes(1);
    });

});
