import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { completeTrip } from "../../../src/services/trip.service.ts";
import { findTripByIdForUpdate, updateTripStatus } from "../../../src/repositories/trip.repository.ts";
import { rejectBookingsByTripId, startTripBookings, completeTripBookings } from "../../../src/services/booking.service.ts";
import type { Trip } from "../../../src/models/models.ts";
import type { Transaction } from "sequelize";
import { carrierId, tripId, setupTransitionTest } from "./helpers.ts";
import connection from "../../../src/config/db.ts";


// ---------------------- MOCKS -------------------- //

// Aislar el servicio de Trips del repositorio y del servicio de reservas
vi.mock("../../../src/repositories/trip.repository.ts", async () =>
    (await import("./mocks.ts")).mockTripRepository()
);

vi.mock("../../../src/services/booking.service.ts", async () =>
    (await import("./mocks.ts")).mockBookingService()
);


describe("Servicio de finalización de viajes", () => {

    const transaction = {} as Transaction;

    let trip: Trip;

    beforeEach(() => {
        trip = setupTransitionTest(transaction, "in_transit");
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
        // Las reservas deben actualizarse antes de cambiar el estado del viaje
        expect(vi.mocked(completeTripBookings).mock.invocationCallOrder[0])
            .toBeLessThan(vi.mocked(updateTripStatus).mock.invocationCallOrder[0]);

        expect(updateTripStatus).toHaveBeenCalledWith(
            trip,
            { status: "completed" },
            transaction
        );

        // Comprobar que no se ejecutan otras operaciones de reservas
        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        expect(startTripBookings).not.toHaveBeenCalled();

    });


    it("debe permitir finalizar un viaje sin reservas", async () => {

        // Simular que no existen reservas que actualizar
        vi.mocked(completeTripBookings)
            .mockResolvedValue(0);

        const result = await completeTrip(tripId, carrierId);

        expect(result.status).toBe("completed");

        expect(updateTripStatus).toHaveBeenCalledWith(
            trip,
            { status: "completed" },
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
