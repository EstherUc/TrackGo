import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cancelTrip } from "../../../src/services/trip.service.ts";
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


describe("Servicio de cancelación de viajes", () => {

    const transaction = {} as Transaction;
    const cancelDescription = "Avería en el vehículo";

    let trip: Trip;

    beforeEach(() => {
        trip = setupTransitionTest(transaction, "published");
    });

    afterEach(() => {
        // Restaurar el método original de Sequelize
        vi.restoreAllMocks();
    });


    // ---------------------- CANCELACIÓN CORRECTA -------------------- //

    it.each([0, 2])(
        "debe cancelar correctamente un viaje rechazando %i reservas",
        async (rejectedBookings) => {

            // Simular el número de reservas rechazadas
            vi.mocked(rejectBookingsByTripId)
                .mockResolvedValue(rejectedBookings);

            // Cancelar el viaje
            const result = await cancelTrip(tripId, carrierId, cancelDescription);

            // Comprobar el resultado de la cancelación
            expect(result.id).toBe(tripId);
            expect(result.status).toBe("cancelled");
            expect(result.cancel_description).toBe(cancelDescription);

            // Comprobar que se inicia una única transacción
            expect(connection.transaction).toHaveBeenCalledTimes(1);

            // Comprobar que se recupera y bloquea el viaje
            expect(findTripByIdForUpdate).toHaveBeenCalledTimes(1);
            expect(findTripByIdForUpdate).toHaveBeenCalledWith(
                tripId,
                transaction
            );

            // Comprobar que solo se rechazan las reservas
            // pendientes y confirmadas
            expect(rejectBookingsByTripId).toHaveBeenCalledTimes(1);
            expect(rejectBookingsByTripId).toHaveBeenCalledWith(
                tripId,
                ["pending", "confirmed"],
                transaction,
            );

            // Comprobar que se actualiza el estado del viaje
            // utilizando la misma transacción
            expect(updateTripStatus).toHaveBeenCalledTimes(1);
            // Las reservas deben actualizarse antes de cambiar el estado del viaje
            expect(vi.mocked(rejectBookingsByTripId).mock.invocationCallOrder[0])
                .toBeLessThan(vi.mocked(updateTripStatus).mock.invocationCallOrder[0]);
            expect(updateTripStatus).toHaveBeenCalledWith(
                trip,
                { status: "cancelled", cancel_description: cancelDescription },
                transaction
            );

            // No ejecutar otras operaciones sobre las reservas
            expect(startTripBookings).not.toHaveBeenCalled();
            expect(completeTripBookings).not.toHaveBeenCalled();
        }
    );


    it("debe permitir cancelar un viaje publicado cuya salida ya ha pasado", async () => {

        // Simular un viaje cuya salida estaba prevista hace una hora
        trip.departure_at = new Date(
            Date.now() - 60 * 60 * 1000
        );

        // Cancelar el viaje
        const result = await cancelTrip(tripId, carrierId, cancelDescription);

        // Comprobar que la fecha de salida no impide la cancelación
        expect(result.status).toBe("cancelled");

        expect(result.cancel_description).toBe(cancelDescription);

        expect(updateTripStatus).toHaveBeenCalledWith(
            trip,
            { status: "cancelled", cancel_description: cancelDescription },
            transaction
        );
    });

    // ---------------------- MOTIVO DE CANCELACIÓN -------------------- //

    it("debe normalizar el motivo antes de almacenarlo", async () => {

        const result = await cancelTrip(
            tripId,
            carrierId,
            "   Avería en el vehículo   "
        );

        // Comprobar que el motivo se devuelve normalizado
        expect(result.cancel_description)
            .toBe(cancelDescription);

        // Comprobar que se almacena el motivo sin espacios en los extremos
        expect(updateTripStatus).toHaveBeenCalledWith(
            trip,
            { status: "cancelled", cancel_description: cancelDescription },
            transaction
        );
    });


    it.each([
        { value: undefined },
        { value: null },
        { value: 123 },
        { value: true },
        { value: [] },
        { value: {} }
    ])(
        "debe rechazar un motivo que no sea un texto: $value",
        async ({ value }) => {

            await expect(
                cancelTrip(
                    tripId,
                    carrierId,
                    value as unknown as string
                )
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 400,
                message: "El motivo de la cancelación debe ser un texto"
            });

            // Comprobar que no se inicia ninguna transacción
            expect(connection.transaction).not.toHaveBeenCalled();

            // Comprobar que no se realizan consultas ni modificaciones
            expect(findTripByIdForUpdate).not.toHaveBeenCalled();
            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
            expect(updateTripStatus).not.toHaveBeenCalled();
        }
    );


    it.each([
        "",
        "   ",
        "\t\n"
    ])(
        "debe rechazar un motivo vacío o compuesto únicamente por espacios",
        async (value) => {

            await expect(
                cancelTrip(tripId, carrierId, value)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 400,
                message: "Debes introducir un motivo de la cancelación"
            });

            // Comprobar que no se inicia ninguna transacción
            expect(connection.transaction).not.toHaveBeenCalled();

            expect(findTripByIdForUpdate).not.toHaveBeenCalled();
            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
            expect(updateTripStatus).not.toHaveBeenCalled();
        }
    );


    // ---------------------- EXISTENCIA Y PROPIEDAD -------------------- //

    it("debe devolver 404 si el viaje no existe", async () => {

        // Simular un viaje inexistente
        vi.mocked(findTripByIdForUpdate)
            .mockResolvedValue(null);

        await expect(
            cancelTrip(tripId, carrierId, cancelDescription)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 404,
            message: "El viaje no existe"
        });

        // Comprobar que no se modifica ninguna reserva ni el viaje
        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        expect(updateTripStatus).not.toHaveBeenCalled();
    });


    it("debe devolver 403 si el viaje pertenece a otro transportista", async () => {

        // Asignar el viaje a otro transportista
        trip.carrier_id = 99;

        await expect(
            cancelTrip(tripId, carrierId, cancelDescription)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 403,
            message: "Solo puedes gestionar tus propios viajes"
        });

        // Comprobar que no se modifica ninguna reserva ni el viaje
        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        expect(updateTripStatus).not.toHaveBeenCalled();
    });


    // ---------------------- ESTADOS NO PERMITIDOS -------------------- //

    it.each([
        "cancelled",
        "in_transit",
        "completed"
    ] as const)(
        "debe devolver 409 si el viaje está en estado %s",
        async (status) => {

            // Establecer un estado que no permite la cancelación
            trip.status = status;

            await expect(
                cancelTrip(tripId, carrierId, cancelDescription)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 409,
                message: "Solo se pueden cancelar viajes publicados"
            });

            // Comprobar que no se modifica ninguna reserva ni el viaje
            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
            expect(updateTripStatus).not.toHaveBeenCalled();
        }
    );


    // ---------------------- GESTIÓN DE ERRORES -------------------- //

    it("debe propagar los errores producidos al consultar el viaje", async () => {

        // Simular un error durante la consulta del viaje
        const error = new Error("Error al consultar el viaje");

        vi.mocked(findTripByIdForUpdate)
            .mockRejectedValue(error);

        await expect(
            cancelTrip(tripId, carrierId, cancelDescription)
        ).rejects.toBe(error);

        // Comprobar que no se continúa con la cancelación
        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        expect(updateTripStatus).not.toHaveBeenCalled();
    });


    it("debe propagar los errores producidos al rechazar las reservas", async () => {

        // Simular un error en el servicio de Bookings
        const error = new Error("Error al rechazar las reservas");

        vi.mocked(rejectBookingsByTripId)
            .mockRejectedValue(error);

        await expect(
            cancelTrip(tripId, carrierId, cancelDescription)
        ).rejects.toBe(error);

        // Comprobar que no se intenta actualizar el viaje
        expect(updateTripStatus).not.toHaveBeenCalled();
    });


    it("debe propagar los errores producidos al actualizar el estado del viaje", async () => {

        // Simular un error durante la actualización del viaje
        const error = new Error("Error al cancelar el viaje");

        vi.mocked(updateTripStatus)
            .mockRejectedValue(error);

        await expect(
            cancelTrip(tripId, carrierId, cancelDescription)
        ).rejects.toBe(error);

        // Comprobar que el rechazo de reservas se había ejecutado
        // utilizando la misma transacción
        expect(rejectBookingsByTripId).toHaveBeenCalledWith(
            tripId,
            ["pending", "confirmed"],
            transaction
        );
    });

});
