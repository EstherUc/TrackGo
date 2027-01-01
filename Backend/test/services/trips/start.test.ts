import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { startTrip } from "../../../src/services/trip.service.ts";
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


describe("Servicio de inicio de viajes", () => {

    const transaction = {} as Transaction;

    let trip: Trip;

    beforeEach(() => {
        trip = setupTransitionTest(transaction, "published");
    });

    afterEach(() => {
        // Restaurar el método original de Sequelize
        vi.restoreAllMocks();
    });


    // ---------------------- INICIO CORRECTO -------------------- //

    it("debe iniciar correctamente un viaje con reservas", async () => {

        const result = await startTrip(tripId, carrierId);

        // Comprobar el resultado devuelto por el servicio
        expect(result).toMatchObject({
            id: tripId,
            carrier_id: carrierId,
            status: "in_transit"
        });

        // Comprobar que solo se inicia una transacción
        expect(connection.transaction).toHaveBeenCalledTimes(1);

        // Comprobar que se recupera y bloquea el viaje
        expect(findTripByIdForUpdate).toHaveBeenCalledWith(
            tripId,
            transaction
        );

        // Comprobar que se delega la actualización de las reservas
        expect(startTripBookings).toHaveBeenCalledTimes(1);

        expect(startTripBookings).toHaveBeenCalledWith(
            tripId,
            transaction
        );

        // Comprobar que se actualiza el viaje con la misma transacción
        expect(updateTripStatus).toHaveBeenCalledTimes(1);
        // Las reservas deben actualizarse antes de cambiar el estado del viaje
        expect(vi.mocked(startTripBookings).mock.invocationCallOrder[0])
            .toBeLessThan(vi.mocked(updateTripStatus).mock.invocationCallOrder[0]);

        expect(updateTripStatus).toHaveBeenCalledWith(
            trip,
            { status: "in_transit" },
            transaction
        );

        // Comprobar que no se duplica la lógica de rechazo
        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        expect(completeTripBookings).not.toHaveBeenCalled();

    });


    it("debe permitir iniciar un viaje sin reservas", async () => {

        // Simular que no existen reservas que actualizar
        vi.mocked(startTripBookings)
            .mockResolvedValue(0);

        const result = await startTrip(tripId, carrierId);

        expect(result.status).toBe("in_transit");

        expect(updateTripStatus).toHaveBeenCalledWith(
            trip,
            { status: "in_transit" },
            transaction
        );
    });


    // ---------------------- FECHAS DEL VIAJE -------------------- //

    it("debe permitir iniciar un viaje antes de la hora prevista de salida", async () => {

        // Simular una salida prevista dentro de dos horas
        trip.departure_at = new Date(
            Date.now() + 2 * 60 * 60 * 1000
        );

        const result = await startTrip(tripId, carrierId);

        expect(result.status).toBe("in_transit");

        // Comprobar que se conserva la fecha prevista
        expect(result.departure_at).toEqual(trip.departure_at);

        expect(updateTripStatus).toHaveBeenCalledTimes(1);
    });


    it("debe permitir iniciar un viaje después de la hora prevista de salida", async () => {

        // Simular que la hora prevista de salida ya ha pasado
        trip.departure_at = new Date(
            Date.now() - 60 * 60 * 1000
        );

        const result = await startTrip(tripId, carrierId);

        expect(result.status).toBe("in_transit");

        // Comprobar que se conserva la fecha prevista
        expect(result.departure_at).toEqual(trip.departure_at);

        expect(updateTripStatus).toHaveBeenCalledTimes(1);
    });


    // ---------------------- EXISTENCIA Y PROPIEDAD -------------------- //

    it("debe devolver 404 si el viaje no existe", async () => {

        vi.mocked(findTripByIdForUpdate)
            .mockResolvedValue(null);

        await expect(
            startTrip(tripId, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 404,
            message: "El viaje no existe"
        });

        // Comprobar que no se modifican viajes ni reservas
        expect(startTripBookings).not.toHaveBeenCalled();
        expect(updateTripStatus).not.toHaveBeenCalled();
    });


    it("debe impedir iniciar un viaje de otro transportista", async () => {

        // Simular un viaje perteneciente a otro transportista
        trip.carrier_id = 99;

        await expect(
            startTrip(tripId, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 403,
            message: "Solo puedes gestionar tus propios viajes"
        });

        expect(startTripBookings).not.toHaveBeenCalled();
        expect(updateTripStatus).not.toHaveBeenCalled();
    });


    // ---------------------- ESTADOS DEL VIAJE -------------------- //

    it.each(["in_transit", "completed", "cancelled"] as const)(
        "debe impedir iniciar un viaje en estado %s",
        async (status) => {

            trip.status = status;

            await expect(
                startTrip(tripId, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 409,
                message: "Solo se pueden iniciar viajes publicados"
            });

            // Comprobar que no se modifica ningún estado
            expect(startTripBookings).not.toHaveBeenCalled();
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
            startTrip(tripId, carrierId)
        ).rejects.toBe(error);

        expect(startTripBookings).not.toHaveBeenCalled();
        expect(updateTripStatus).not.toHaveBeenCalled();
    });


    it("debe propagar un error al actualizar las reservas", async () => {

        const error = new Error(
            "Error al actualizar las reservas"
        );

        vi.mocked(startTripBookings)
            .mockRejectedValue(error);

        await expect(
            startTrip(tripId, carrierId)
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
            startTrip(tripId, carrierId)
        ).rejects.toBe(error);

        // Comprobar que previamente se ha delegado
        // la actualización de las reservas en la misma transacción
        expect(startTripBookings).toHaveBeenCalledWith(
            tripId,
            transaction
        );
    });

});
