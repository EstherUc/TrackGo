import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { updateTrip } from "../../../src/services/trip.service.ts";
import { findTripByIdForUpdate, updateTrip as updateTripInRepository } from "../../../src/repositories/trip.repository.ts";
import { getCommittedCapacityByTripId, getPendingBookingsByTripId, rejectBookingsByTripId } from "../../../src/services/booking.service.ts";
import { Trip } from "../../../src/models/models.ts";
import type { Transaction } from "sequelize";
import { carrierId, tripId, expectedTripData, pendingBookings, setupEditionTest } from "./helpers.ts";
import connection from "../../../src/config/db.ts";


// ---------------------- MOCKS -------------------- //

// Aislar el servicio de Trips del repositorio y del servicio de reservas
vi.mock("../../../src/repositories/trip.repository.ts", async () =>
    (await import("./mocks.ts")).mockTripRepository()
);

vi.mock("../../../src/services/booking.service.ts", async () =>
    (await import("./mocks.ts")).mockBookingService()
);


describe("Servicio de edición de viajes - Capacidad", () => {

    const transaction = {} as Transaction;

    let trip: Trip;

    beforeEach(() => {
        trip = setupEditionTest(transaction);
    });

    afterEach(() => {
        // Restaurar el método original de Sequelize
        vi.restoreAllMocks();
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
        expect(getCommittedCapacityByTripId).not.toHaveBeenCalled();
        expect(getPendingBookingsByTripId).not.toHaveBeenCalled();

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

    it("no debe modificar el viaje si falla la consulta de capacidad comprometida", async () => {

        const error = new Error("Error al consultar la capacidad");
        vi.mocked(getCommittedCapacityByTripId).mockRejectedValue(error);

        await expect(updateTrip(tripId, {
            capacity_l: 2000
        }, carrierId)).rejects.toBe(error);

        expect(updateTripInRepository).not.toHaveBeenCalled();
        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
    });
});
