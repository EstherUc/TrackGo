import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import request from "supertest";

import type { Transaction } from "sequelize";
import type { Trip } from "../../../src/models/models.ts";

import { findUserAuthDataById } from "../../../src/repositories/auth.repository.ts";
import {
    findTripByIdForUpdate,
    updateTrip as updateTripInRepository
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

describe("Ruta de edición de viajes", () => {

    const url = `/trips/${tripId}`;

    const validUpdateBody = {
        capacity_l: 3000
    };

    // Simular una transacción de Sequelize
    const transaction = {} as Transaction;

    let trip: Trip;


    beforeEach(() => {

        vi.resetAllMocks();

        // Simular un transportista verificado
        mockAuthenticatedUser("carrier", "verified");

        // Preparar el viaje, la transacción y las operaciones de actualización.
        trip = mockTripForUpdate(transaction);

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
            expect(response.body).toEqual({
                error: "No tienes permisos para acceder a este recurso"
            });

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
            expect(response.body).toEqual({
                error: "Tu cuenta todavía no está verificada"
            });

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


    it("debe comprobar el rol antes de validar la petición", async () => {

        mockAuthenticatedUser("client", null);

        const response = await request(app)
            .patch("/trips/abc")
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send({});

        expect(response.status).toBe(403);
        expect(response.body).toEqual({
            error: "No tienes permisos para acceder a este recurso"
        });

        expect(connection.transaction).not.toHaveBeenCalled();
    });


    it("debe comprobar la verificación antes de validar la petición", async () => {

        mockAuthenticatedUser("carrier", "pending");

        const response = await request(app)
            .patch("/trips/abc")
            .set("Cookie", `token=${createTestToken(carrierId)}`)
            .send({});

        expect(response.status).toBe(403);
        expect(response.body).toEqual({
            error: "Tu cuenta todavía no está verificada"
        });

        expect(connection.transaction).not.toHaveBeenCalled();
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

        expect(findUserAuthDataById).toHaveBeenCalledTimes(1);
    });


    it("debe permitir editar un viaje utilizando un token Bearer", async () => {

        const response = await request(app)
            .patch(url)
            .set("Authorization", `Bearer ${createTestToken(carrierId)}`)
            .send(validUpdateBody);

        expect(response.status).toBe(200);

        expect(updateTripInRepository).toHaveBeenCalledTimes(1);
        expect(findUserAuthDataById).toHaveBeenCalledTimes(1);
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
        expect(findUserAuthDataById).toHaveBeenCalledTimes(2);
    });

});
