import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { updateTrip } from "../../../src/services/trip.service.ts";
import { updateTrip as updateTripInRepository } from "../../../src/repositories/trip.repository.ts";
import { hasBookingsByTripId, getPendingBookingsByTripId, hasConfirmedBookingsByTripId, rejectBookingsByTripId } from "../../../src/services/booking.service.ts";
import type { UpdateTripBody, UpdateTripData } from "../../../src/types/trip.types.ts";
import type { Trip } from "../../../src/models/models.ts";
import type { Transaction } from "sequelize";
import { carrierId, tripId, now, pendingBookings, setupEditionTest } from "./helpers.ts";
import connection from "../../../src/config/db.ts";


// ---------------------- MOCKS -------------------- //

// Aislar el servicio de Trips del repositorio y del servicio de reservas
vi.mock("../../../src/repositories/trip.repository.ts", async () =>
    (await import("./mocks.ts")).mockTripRepository()
);

vi.mock("../../../src/services/booking.service.ts", async () =>
    (await import("./mocks.ts")).mockBookingService()
);


describe("Servicio de edición de viajes - Reservas", () => {

    const transaction = {} as Transaction;

    let trip: Trip;

    beforeEach(() => {
        trip = setupEditionTest(transaction);
    });

    afterEach(() => {
        // Restaurar el método original de Sequelize
        vi.restoreAllMocks();
    });


    // ---------------------- MODIFICACIÓN DE MUNICIPIOS Y TARIFAS -------------------- //

    // Cambios permitidos únicamente antes de recibir solicitudes
    const protectedChanges: UpdateTripBody[] = [
        { origin_id: 1111 },
        { destination_id: 2222 },
        { price_per_m3_cents: 4000 },
        { min_price_cents: 0 }
    ];


    it.each(protectedChanges)(
        "debe permitir el cambio si no existen solicitudes: %j",
        async (body) => {

            const result = await updateTrip(tripId, body, carrierId);

            expect(result).toMatchObject({
                data: body,
                warnings: []
            });

            // Comprobar que se han consultado las reservas
            expect(hasBookingsByTripId).toHaveBeenCalledWith(
                tripId,
                transaction
            );

            // Comprobar que se ha actualizado el viaje
            expect(updateTripInRepository).toHaveBeenCalledWith(
                trip,
                body,
                transaction
            );

            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        }
    );


    it.each(protectedChanges)(
        "debe impedir el cambio si existe alguna solicitud: %j",
        async (body) => {

            // Simular que el viaje ha recibido alguna solicitud
            vi.mocked(hasBookingsByTripId)
                .mockResolvedValue(true);

            await expect(
                updateTrip(tripId, body, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 409
            });

            expect(hasBookingsByTripId).toHaveBeenCalledWith(
                tripId,
                transaction
            );

            // Comprobar que no se modifica el viaje ni sus reservas
            expect(updateTripInRepository).not.toHaveBeenCalled();
            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        }
    );


    it("debe consultar una sola vez si existen reservas al modificar municipios y tarifas", async () => {

        const body = {
            destination_id: 2222,
            price_per_m3_cents: 4000
        };

        await updateTrip(tripId, body, carrierId);

        expect(hasBookingsByTripId).toHaveBeenCalledTimes(1);

        expect(updateTripInRepository).toHaveBeenCalledWith(
            trip,
            body,
            transaction
        );
    });


    it("debe permitir enviar los municipios y tarifas actuales aunque existan reservas", async () => {

        vi.mocked(hasBookingsByTripId)
            .mockResolvedValue(true);

        const result = await updateTrip(tripId, {
            origin_id: trip.origin_id,
            destination_id: trip.destination_id,
            price_per_m3_cents: trip.price_per_m3_cents,
            min_price_cents: trip.min_price_cents
        }, carrierId);

        // Los datos enviados no representan cambios reales
        expect(result).toEqual({
            data: trip,
            warnings: []
        });

        expect(hasBookingsByTripId).not.toHaveBeenCalled();
        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    // ---------------------- MODIFICACIÓN DE CONDICIONES ESENCIALES -------------------- //

    // Datos recibidos y datos preparados para actualizar el viaje
    const essentialUpdates: {
        body: UpdateTripBody;
        data: UpdateTripData;
    }[] = [
        {
            body: { pickup_point: "Nuevo punto de recogida" },
            data: { pickup_point: "Nuevo punto de recogida" }
        },
        {
            body: { delivery_point: "Nuevo punto de entrega" },
            data: { delivery_point: "Nuevo punto de entrega" }
        },
        {
            body: {
                departure_at: new Date(
                    now + 25 * 60 * 60 * 1000
                ).toISOString()
            },
            data: {
                departure_at: new Date(
                    now + 25 * 60 * 60 * 1000
                )
            }
        },
        {
            body: {
                arrival_at: new Date(
                    now + 49 * 60 * 60 * 1000
                ).toISOString()
            },
            data: {
                arrival_at: new Date(
                    now + 49 * 60 * 60 * 1000
                )
            }
        }
    ];


    it.each(essentialUpdates)(
        "debe permitir el cambio si no hay confirmadas ni pendientes: %j",
        async ({ body, data }) => {

            const result = await updateTrip(tripId, body, carrierId);

            expect(result).toMatchObject({
                data,
                warnings: []
            });

            expect(hasConfirmedBookingsByTripId).toHaveBeenCalledWith(
                tripId,
                transaction
            );

            expect(getPendingBookingsByTripId).toHaveBeenCalledWith(
                tripId,
                transaction
            );

            expect(updateTripInRepository).toHaveBeenCalledWith(
                trip,
                data,
                transaction
            );

            // No hay solicitudes que rechazar
            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        }
    );


    it.each(essentialUpdates)(
        "debe impedir el cambio si existen reservas confirmadas: %j",
        async ({ body }) => {

            vi.mocked(hasConfirmedBookingsByTripId)
                .mockResolvedValue(true);

            await expect(
                updateTrip(tripId, body, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 409
            });

            expect(getPendingBookingsByTripId).not.toHaveBeenCalled();

            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
            expect(updateTripInRepository).not.toHaveBeenCalled();
        }
    );

    // ---------------------- CONFIRMACIÓN DEL RECHAZO DE SOLICITUDES -------------------- //
    it.each(essentialUpdates)(
        "debe solicitar confirmación si existen reservas pendientes: %j",
        async ({ body }) => {

            vi.mocked(getPendingBookingsByTripId)
                .mockResolvedValue(pendingBookings);

            const result = await updateTrip(tripId, body, carrierId);

            // Comprobar que se solicita la confirmación del transportista
            expect(result).toEqual({
                requires_confirmation: true,
                code: "PENDING_BOOKINGS_WILL_BE_REJECTED",
                error: "Si modificas las condiciones del viaje, se rechazarán sus solicitudes pendientes. Debes confirmar la operación",
                booking_ids: [5, 6]
            });

            // No se debe modificar nada hasta recibir la confirmación
            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
            expect(updateTripInRepository).not.toHaveBeenCalled();
        }
    );


    it("debe rechazar las pendientes y actualizar el viaje cuando se confirma la operación", async () => {

        vi.mocked(getPendingBookingsByTripId)
            .mockResolvedValue(pendingBookings);

        vi.mocked(rejectBookingsByTripId)
            .mockResolvedValue(2);

        const result = await updateTrip(tripId, {
            pickup_point: "Nuevo almacén",
            confirm_pending_rejection_ids: [5, 6]
        }, carrierId);

        expect(result).toMatchObject({
            data: {
                pickup_point: "Nuevo almacén"
            },
            warnings: []
        });

        // Comprobar que solo se rechazan las solicitudes pendientes
        expect(rejectBookingsByTripId).toHaveBeenCalledWith(
            tripId,
            ["pending"],
            transaction
        );

        // Comprobar que los identificadores de confirmación no se guardan en el viaje
        expect(updateTripInRepository).toHaveBeenCalledWith(
            trip,
            { pickup_point: "Nuevo almacén" },
            transaction
        );

        // Ambas operaciones utilizan una única transacción
        expect(connection.transaction).toHaveBeenCalledTimes(1);
    });


    it.each([
        { ids: [5] },
        { ids: [999] }
    ])(
        "debe volver a solicitar confirmación si no se han aceptado todos los rechazos: $ids",
        async ({ ids }) => {

            vi.mocked(getPendingBookingsByTripId)
                .mockResolvedValue(pendingBookings);

            const result = await updateTrip(tripId, {
                pickup_point: "Nuevo almacén",
                confirm_pending_rejection_ids: ids
            }, carrierId);

            expect(result).toMatchObject({
                requires_confirmation: true,
                booking_ids: [5, 6]
            });

            expect(rejectBookingsByTripId).not.toHaveBeenCalled();
            expect(updateTripInRepository).not.toHaveBeenCalled();
        }
    );


    it("debe volver a solicitar confirmación si aparece una nueva solicitud pendiente", async () => {

        // Simular las solicitudes existentes en la primera petición
        vi.mocked(getPendingBookingsByTripId)
            .mockResolvedValueOnce([
                {
                    id: 5,
                    volume_l: 500,
                    weight_g: 200000
                }
            ])
            // Simular que aparece una segunda solicitud antes de confirmar
            .mockResolvedValueOnce(pendingBookings);

        const firstResult = await updateTrip(tripId, {
            pickup_point: "Nuevo almacén"
        }, carrierId);

        expect(firstResult).toMatchObject({
            requires_confirmation: true,
            booking_ids: [5]
        });

        // Confirmar el rechazo únicamente de la solicitud inicial
        const secondResult = await updateTrip(tripId, {
            pickup_point: "Nuevo almacén",
            confirm_pending_rejection_ids: [5]
        }, carrierId);

        // El transportista debe aceptar también el rechazo de la nueva solicitud
        expect(secondResult).toMatchObject({
            requires_confirmation: true,
            booking_ids: [5, 6]
        });

        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe permitir confirmar si alguna de las solicitudes ha dejado de estar pendiente", async () => {

        // Simular que una de las solicitudes ya no está pendiente
        vi.mocked(getPendingBookingsByTripId)
            .mockResolvedValue([
                {
                    id: 5,
                    volume_l: 500,
                    weight_g: 200000
                }
            ]);

        const result = await updateTrip(tripId, {
            pickup_point: "Nuevo almacén",
            confirm_pending_rejection_ids: [5, 6]
        }, carrierId);

        expect(result).toMatchObject({
            warnings: []
        });

        expect(rejectBookingsByTripId).toHaveBeenCalledWith(
            tripId,
            ["pending"],
            transaction
        );

        expect(updateTripInRepository).toHaveBeenCalledTimes(1);
    });


    it("debe impedir la edición si una reserva ha sido confirmada antes de aceptar los rechazos", async () => {

        vi.mocked(hasConfirmedBookingsByTripId)
            .mockResolvedValue(true);

        await expect(
            updateTrip(tripId, {
                pickup_point: "Nuevo almacén",
                confirm_pending_rejection_ids: [5, 6]
            }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 409
        });

        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
        expect(updateTripInRepository).not.toHaveBeenCalled();
    });
    // ---------------------- ERRORES DE INTEGRACIÓN CON BOOKINGS -------------------- //

    it("no debe actualizar el viaje si falla la consulta de reservas", async () => {

        const error = new Error("Error al consultar las reservas");

        vi.mocked(hasBookingsByTripId)
            .mockRejectedValue(error);

        await expect(
            updateTrip(tripId, { destination_id: 2222 }, carrierId)
        ).rejects.toBe(error);

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("no debe actualizar el viaje si falla el rechazo de las reservas", async () => {

        vi.mocked(getPendingBookingsByTripId)
            .mockResolvedValue(pendingBookings);

        const error = new Error("Error al rechazar las reservas");

        vi.mocked(rejectBookingsByTripId)
            .mockRejectedValue(error);

        await expect(
            updateTrip(tripId, {
                pickup_point: "Nuevo almacén",
                confirm_pending_rejection_ids: [5, 6]
            }, carrierId)
        ).rejects.toBe(error);

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe propagar el error si falla la actualización después de rechazar las reservas", async () => {

        vi.mocked(getPendingBookingsByTripId)
            .mockResolvedValue(pendingBookings);

        vi.mocked(rejectBookingsByTripId)
            .mockResolvedValue(2);

        const error = new Error("Error al actualizar el viaje");

        vi.mocked(updateTripInRepository)
            .mockRejectedValue(error);

        await expect(
            updateTrip(tripId, {
                pickup_point: "Nuevo almacén",
                confirm_pending_rejection_ids: [5, 6]
            }, carrierId)
        ).rejects.toBe(error);

        expect(rejectBookingsByTripId).toHaveBeenCalledWith(
            tripId,
            ["pending"],
            transaction
        );

        expect(updateTripInRepository).toHaveBeenCalledWith(
            trip,
            { pickup_point: "Nuevo almacén" },
            transaction
        );

        expect(connection.transaction).toHaveBeenCalledTimes(1);
    });

    it("debe priorizar la restricción de municipios si también se cambian tarifas", async () => {

        vi.mocked(hasBookingsByTripId).mockResolvedValue(true);

        await expect(updateTrip(tripId, {
            destination_id: 2222,
            price_per_m3_cents: 4000
        }, carrierId)).rejects.toMatchObject({
            status: 409,
            message: "No se pueden modificar los municipios de un viaje que ya tiene solicitudes de reserva. Debes cancelar el viaje y publicar uno nuevo"
        });

        expect(hasBookingsByTripId).toHaveBeenCalledTimes(1);
        expect(updateTripInRepository).not.toHaveBeenCalled();
        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
    });

    it("no debe modificar el viaje si falla la consulta de solicitudes pendientes", async () => {

        const error = new Error("Error al consultar solicitudes pendientes");
        vi.mocked(getPendingBookingsByTripId).mockRejectedValue(error);

        await expect(updateTrip(tripId, {
            pickup_point: "Nuevo almacén"
        }, carrierId)).rejects.toBe(error);

        expect(updateTripInRepository).not.toHaveBeenCalled();
        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
    });
});
