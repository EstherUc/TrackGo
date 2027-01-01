import { describe, it, expect, beforeAll, afterAll } from "vitest";

import connection from "../../../src/config/db.ts";
import { Trip, Booking } from "../../../src/models/models.ts";
import { cancelTrip } from "../../../src/services/trip.service.ts";
import { confirm } from "../../../src/services/booking.service.ts";

import { withTripFixture, withTripPairFixture, createTestBooking } from "./fixtures.ts";


// ---------------------- TESTS DE INTEGRACIÓN -------------------- //

describe("Integración de cancelación de viajes con PostgreSQL", () => {
    const cancelDescription = "Avería en el vehículo";

    beforeAll(async () => {
        await connection.authenticate();
    });

    afterAll(async () => {
        await connection.close();
    });

    // ---------------------- CANCELACIÓN CORRECTA -------------------- //

    it("debe cancelar un viaje sin reservas y guardar el cambio en PostgreSQL", async () => {
        await withTripFixture(async ({ trip, carrier }) => {
            // Cancelar el viaje enviando un motivo con espacios exteriores
            const result = await cancelTrip(
                trip.id,
                carrier.id,
                `  ${cancelDescription}  `,
            );

            // Consultar el viaje después de finalizar la transacción
            const storedTrip = await Trip.findByPk(trip.id);

            expect(result.status).toBe("cancelled");
            expect(storedTrip?.status).toBe("cancelled");

            // Comprobar que el motivo se ha normalizado y almacenado
            expect(result.cancel_description).toBe(cancelDescription);
            expect(storedTrip?.cancel_description).toBe(cancelDescription);

            // Comprobar que se conserva el propietario
            expect(storedTrip?.carrier_id).toBe(carrier.id);
        });
    });

    it("debe rechazar las reservas pendientes y confirmadas sin modificar otras reservas", async () => {
        await withTripPairFixture(async (fixture) => {
            const { trip, carrier, anotherTrip } = fixture;

            // Crear reservas en diferentes estados
            const pendingBooking = await createTestBooking(fixture, "pending");

            const confirmedBooking = await createTestBooking(fixture, "confirmed");

            const rejectedBooking = await createTestBooking(fixture, "rejected");

            const cancelledBooking = await createTestBooking(fixture, "cancelled");

            // Crear una reserva perteneciente a otro viaje
            const anotherBooking = await createTestBooking(fixture, "pending", { trip_id: anotherTrip.id });

            // Cancelar el viaje
            await cancelTrip(trip.id, carrier.id, cancelDescription);

            // Comprobar los estados almacenados en PostgreSQL
            await trip.reload();
            await pendingBooking.reload();
            await confirmedBooking.reload();
            await rejectedBooking.reload();
            await cancelledBooking.reload();
            await anotherBooking.reload();
            await anotherTrip.reload();

            // Comprobar que se ha cancelado el viaje
            expect(trip.status).toBe("cancelled");
            expect(trip.cancel_description).toBe(cancelDescription);

            // Las pendientes y confirmadas pasan a rechazadas
            expect(pendingBooking.status).toBe("rejected");
            expect(confirmedBooking.status).toBe("rejected");

            // Las reservas previamente rechazadas o canceladas
            // conservan su estado
            expect(rejectedBooking.status).toBe("rejected");
            expect(cancelledBooking.status).toBe("cancelled");
            expect(cancelledBooking.cancel_description).toBe("Cancelación de prueba");

            // Los demás viajes y sus reservas no se modifican
            expect(anotherTrip.status).toBe("published");
            expect(anotherTrip.cancel_description).toBeNull();
            expect(anotherBooking.status).toBe("pending");
        });
    });

    // ---------------------- REGLAS DE NEGOCIO -------------------- //

    it("debe permitir cancelar un viaje publicado cuya salida ya ha pasado", async () => {
        await withTripFixture(async (fixture) => {
            const { trip, carrier } = fixture;

            // Crear una reserva confirmada
            const booking = await createTestBooking(fixture, "confirmed");

            // Simular que ha pasado la hora prevista de salida,
            // pero el transportista todavía no ha iniciado el viaje
            await trip.update({
                departure_at: new Date(Date.now() - 60 * 60 * 1000),
            });

            // Cancelar el viaje
            await cancelTrip(trip.id, carrier.id, cancelDescription);

            await trip.reload();
            await booking.reload();

            expect(trip.status).toBe("cancelled");
            expect(trip.cancel_description).toBe(cancelDescription);
            expect(booking.status).toBe("rejected");
        });
    });

    it("debe impedir cancelar un viaje que ya está en tránsito", async () => {
        await withTripFixture(async (fixture) => {
            const { trip, carrier } = fixture;

            // Simular que el viaje ya ha comenzado
            await trip.update({
                status: "in_transit",
            });

            const booking = await createTestBooking(fixture, "in_transit");

            await expect(
                cancelTrip(trip.id, carrier.id, cancelDescription),
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 409,
            });

            await trip.reload();
            await booking.reload();

            // Comprobar que ambos conservan su estado original
            expect(trip.status).toBe("in_transit");
            expect(trip.cancel_description).toBeNull(); // El motivo no debe almacenarse si la cancelación no está permitida
            expect(booking.status).toBe("in_transit");
        });
    });

    it("no debe modificar el viaje ni sus reservas si el motivo está vacío", async () => {
        await withTripFixture(async (fixture) => {
            const { trip, carrier } = fixture;

            // Crear una reserva pendiente
            const booking = await createTestBooking(fixture, "pending");

            // Intentar cancelar enviando únicamente espacios
            await expect(
                cancelTrip(trip.id, carrier.id, "   "),
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 400,
                message: "Debes introducir un motivo de la cancelación",
            });

            // Recuperar los datos almacenados en PostgreSQL
            await trip.reload();
            await booking.reload();

            // Comprobar que no se ha producido ningún cambio
            expect(trip.status).toBe("published");
            expect(trip.cancel_description).toBeNull();
            expect(booking.status).toBe("pending");
        });
    });

    // ---------------------- ROLLBACK DE LA TRANSACCIÓN -------------------- //

    it("debe deshacer todos los cambios si falla la operación después de actualizar el viaje", async () => {
        await withTripFixture(async (fixture) => {
            const { trip, carrier } = fixture;

            const pendingBooking = await createTestBooking(fixture, "pending");

            const confirmedBooking = await createTestBooking(fixture, "confirmed");

            // Preparar un error para provocar el rollback
            const error = new Error("Error provocado después de cancelar el viaje");

            const hookName = "simulateTripCancellationFailure";

            // Provocar un error después de la actualización real
            Trip.addHook("afterUpdate", hookName, async (updatedTrip, options) => {
                // Asegurar que solo afecta al viaje de esta prueba
                if (updatedTrip.getDataValue("id") !== trip.id) {
                    return;
                }

                // Comprobar que existe una transacción
                expect(options.transaction).toBeDefined();

                // Consultar las reservas dentro de la misma transacción
                const pending = await Booking.findByPk(pendingBooking.id, {
                    transaction: options.transaction,
                });

                const confirmed = await Booking.findByPk(confirmedBooking.id, {
                    transaction: options.transaction,
                });

                // Comprobar que los cambios ya se han producido
                expect(pending?.status).toBe("rejected");
                expect(confirmed?.status).toBe("rejected");

                expect(updatedTrip.getDataValue("status")).toBe("cancelled");

                // Comprobar que el motivo también se ha actualizado dentro de la transacción
                expect(updatedTrip.getDataValue("cancel_description")).toBe(
                    cancelDescription,
                );

                // Provocar el fallo antes de confirmar la transacción
                throw error;
            });

            try {
                await expect(
                    cancelTrip(trip.id, carrier.id, cancelDescription),
                ).rejects.toBe(error);
            } finally {
                // Eliminar el hook para no afectar a otros tests
                Trip.removeHook("afterUpdate", hookName);
            }

            // Consultar PostgreSQL después del rollback
            await trip.reload();
            await pendingBooking.reload();
            await confirmedBooking.reload();

            // Todos los cambios deben haberse deshecho
            expect(trip.status).toBe("published");
            expect(trip.cancel_description).toBeNull(); // El rollback también debe deshacer el guardado del motivo
            expect(pendingBooking.status).toBe("pending");
            expect(confirmedBooking.status).toBe("confirmed");
        });
    });

    // ---------------------- OPERACIONES CONCURRENTES -------------------- //

    it("debe mantener la consistencia al cancelar un viaje mientras se confirma una reserva", async () => {

        await withTripFixture(async (fixture) => {

            const { trip, carrier } = fixture;

            const booking = await createTestBooking(fixture, "pending");

            // Ejecutar ambas operaciones concurrentemente.
            const [cancellationResult, confirmationResult] = await Promise.allSettled([
                cancelTrip(trip.id, carrier.id, cancelDescription),
                confirm(booking.id, carrier.id)
            ]);

            expect(cancellationResult.status).toBe("fulfilled");

            // Si la cancelación se ejecutó primero, la confirmación devuelve un conflicto.
            if (confirmationResult.status === "rejected") {
                expect(confirmationResult.reason).toMatchObject({
                    name: "HttpError",
                    status: 409
                });
            }

            await trip.reload();
            await booking.reload();

            // Independientemente del orden, el viaje debe estar cancelado y la reserva rechazada.
            expect(trip.status).toBe("cancelled");
            expect(trip.cancel_description).toBe(cancelDescription);
            expect(booking.status).toBe("rejected");
        });
    });


    it("debe conservar el motivo de la cancelación que se completa correctamente", async () => {

        await withTripFixture(async ({ trip, carrier }) => {

            const firstDescription = "Avería en el vehículo";
            const secondDescription = "Problemas logísticos";

            const results = await Promise.allSettled([
                cancelTrip(trip.id, carrier.id, firstDescription),
                cancelTrip(trip.id, carrier.id, secondDescription)
            ]);

            const successfulOperations = results.filter(
                result => result.status === "fulfilled"
            );

            const failedOperations = results.filter(
                result => result.status === "rejected"
            );

            expect(successfulOperations).toHaveLength(1);
            expect(failedOperations).toHaveLength(1);

            expect(failedOperations[0]?.reason).toMatchObject({
                status: 409,
                message: "Solo se pueden cancelar viajes publicados"
            });

            await trip.reload();

            expect(trip.status).toBe("cancelled");

            // Conservar exactamente el motivo de la operación exitosa.
            expect(trip.cancel_description).toBe(
                successfulOperations[0]?.value.cancel_description
            );

            const expectedDescription = results[0]?.status === "fulfilled"
                ? firstDescription
                : secondDescription;

            expect(trip.cancel_description).toBe(expectedDescription);
        });
    });

});
