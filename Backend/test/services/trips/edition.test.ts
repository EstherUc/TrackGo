import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { updateTrip } from "../../../src/services/trip.service.ts";
import { findTripByIdForUpdate, updateTrip as updateTripInRepository } from "../../../src/repositories/trip.repository.ts";
import { hasBookingsByTripId, getCommittedCapacityByTripId, getPendingBookingsByTripId, hasConfirmedBookingsByTripId, rejectBookingsByTripId } from "../../../src/services/booking.service.ts";
import type { Trip } from "../../../src/models/models.ts";
import type { Transaction } from "sequelize";
import { carrierId, tripId, validTripBody, setupEditionTest } from "./helpers.ts";


// ---------------------- MOCKS -------------------- //

// Aislar el servicio de Trips del repositorio y del servicio de reservas
vi.mock("../../../src/repositories/trip.repository.ts", async () =>
    (await import("./mocks.ts")).mockTripRepository()
);

vi.mock("../../../src/services/booking.service.ts", async () =>
    (await import("./mocks.ts")).mockBookingService()
);


describe("Servicio de edición de viajes - Validación y cambios", () => {

    const transaction = {} as Transaction;

    let trip: Trip;

    beforeEach(() => {
        trip = setupEditionTest(transaction);
    });

    afterEach(() => {
        // Restaurar el método original de Sequelize
        vi.restoreAllMocks();
    });


    // ---------------------- ESTADO DEL VIAJE -------------------- //

    it("debe devolver 404 si el viaje no existe", async () => {

        vi.mocked(findTripByIdForUpdate)
            .mockResolvedValue(null);

        await expect(
            updateTrip(tripId, { capacity_l: 3000 }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 404
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe impedir editar un viaje de otro transportista", async () => {

        trip.carrier_id = 99;

        await expect(
            updateTrip(tripId, { capacity_l: 3000 }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 403,
            message: "Solo puedes editar tus propios viajes"
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it.each(["in_transit", "completed", "cancelled"] as const)(
        "debe impedir editar un viaje en estado %s",
        async (status) => {

            trip.status = status;

            await expect(
                updateTrip(tripId, { capacity_l: 3000 }, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 409
            });

            expect(updateTripInRepository).not.toHaveBeenCalled();
        }
    );


    it("debe impedir editar un viaje cuya salida ya ha pasado", async () => {

        trip.departure_at = new Date(Date.now() - 60000);

        await expect(
            updateTrip(tripId, { capacity_l: 3000 }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 409
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    // ---------------------- VALIDACIÓN DE LOS CAMBIOS -------------------- //

    it("debe impedir que el origen coincida con el destino actual", async () => {

        await expect(
            updateTrip(tripId, {
                origin_id: trip.destination_id
            }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 400
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe impedir que el destino coincida con el origen actual", async () => {

        await expect(
            updateTrip(tripId, {
                destination_id: trip.origin_id
            }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 400
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it.each([
        { departure_at: "fecha-invalida" },
        { arrival_at: "fecha-invalida" }
    ])("debe impedir introducir una fecha inválida: %j", async (body) => {

        await expect(
            updateTrip(tripId, body, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 400
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe impedir modificar la salida a una fecha pasada", async () => {

        await expect(
            updateTrip(tripId, {
                departure_at: new Date(Date.now() - 60000).toISOString()
            }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 400
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe impedir que la salida sea igual a la llegada actual", async () => {

        await expect(
            updateTrip(tripId, {
                departure_at: trip.arrival_at.toISOString()
            }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 400
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe impedir que la llegada sea anterior a la salida actual", async () => {

        await expect(
            updateTrip(tripId, {
                arrival_at: new Date(
                    trip.departure_at.getTime() - 60000
                ).toISOString()
            }, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 400
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    // ---------------------- EDICIÓN SIN CAMBIOS -------------------- //

    it("debe devolver el viaje sin actualizarlo si los datos son iguales", async () => {

        const result = await updateTrip(
            tripId,
            validTripBody,
            carrierId
        );

        expect(result).toEqual({
            data: trip,
            warnings: []
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
        expect(hasBookingsByTripId).not.toHaveBeenCalled();
        expect(hasConfirmedBookingsByTripId).not.toHaveBeenCalled();
        expect(getCommittedCapacityByTripId).not.toHaveBeenCalled();
        expect(getPendingBookingsByTripId).not.toHaveBeenCalled();
        expect(rejectBookingsByTripId).not.toHaveBeenCalled();
    });


    it("debe ignorar los espacios adicionales en los puntos de recogida y entrega", async () => {

        const result = await updateTrip(tripId, {
            pickup_point: `  ${trip.pickup_point}  `,
            delivery_point: `  ${trip.delivery_point}  `
        }, carrierId);

        expect(result).toEqual({
            data: trip,
            warnings: []
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe reconocer fechas equivalentes con formatos diferentes", async () => {

        const result = await updateTrip(tripId, {
            departure_at: trip.departure_at.toISOString()
                .replace("Z", "+00:00")
        }, carrierId);

        expect(result).toEqual({
            data: trip,
            warnings: []
        });

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });

    it("debe enviar al repositorio únicamente los campos modificados", async () => {

        vi.mocked(updateTripInRepository)
            .mockResolvedValue(trip);

        await updateTrip(tripId, {
            ...validTripBody,
            capacity_l: 3000
        }, carrierId);

        expect(updateTripInRepository).toHaveBeenCalledWith(
            trip,
            { capacity_l: 3000 },
            transaction
        );
    });
    // ---------------------- ERRORES DEL REPOSITORIO -------------------- //

    it("debe propagar un error al consultar el viaje", async () => {

        const error = new Error("Error al consultar el viaje");

        vi.mocked(findTripByIdForUpdate)
            .mockRejectedValue(error);

        await expect(
            updateTrip(tripId, { capacity_l: 3000 }, carrierId)
        ).rejects.toBe(error);

        expect(updateTripInRepository).not.toHaveBeenCalled();
    });


    it("debe propagar un error al actualizar el viaje", async () => {

        const error = new Error("Error al actualizar el viaje");

        vi.mocked(updateTripInRepository)
            .mockRejectedValue(error);

        await expect(
            updateTrip(tripId, { capacity_l: 3000 }, carrierId)
        ).rejects.toBe(error);
    });

    it.each(["pickup_point", "delivery_point"] as const)(
        "debe normalizar un nuevo valor de %s antes de guardarlo",
        async (field) => {

            const result = await updateTrip(tripId, {
                [field]: "   Nuevo almacén   "
            }, carrierId);

            expect(result).toMatchObject({
                data: { [field]: "Nuevo almacén" },
                warnings: []
            });

            expect(updateTripInRepository).toHaveBeenCalledWith(
                trip,
                { [field]: "Nuevo almacén" },
                transaction
            );
        }
    );

    it("debe ignorar campos protegidos al preparar los cambios del viaje", async () => {

        const body = {
            capacity_l: 3000,
            carrier_id: 999,
            status: "completed",
            cancel_description: "Motivo no permitido"
        };

        await updateTrip(tripId, body, carrierId);

        expect(updateTripInRepository).toHaveBeenCalledWith(
            trip,
            { capacity_l: 3000 },
            transaction
        );
    });
});
