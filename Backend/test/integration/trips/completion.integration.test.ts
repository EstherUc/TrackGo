import { describe, it, expect, beforeAll, afterAll } from "vitest";

import connection from "../../../src/config/db.ts";
import { Trip, Booking } from "../../../src/models/models.ts";
import { startTrip, completeTrip } from "../../../src/services/trip.service.ts";

import { withTripFixture, withTripPairFixture, createTestBooking } from "./fixtures.ts";


// ---------------------- TESTS DE INTEGRACIÓN -------------------- //

describe("Integración de finalización de viajes con PostgreSQL", () => {

    beforeAll(async () => {

        await connection.authenticate();
    });


    afterAll(async () => {

        await connection.close();
    });



    // ---------------------- FINALIZACIÓN CORRECTA -------------------- //

    it("debe finalizar correctamente un viaje sin reservas", async () => {

        await withTripFixture(async ({ trip, carrier }) => {

            // Iniciar el viaje mediante el servicio real
            await startTrip(trip.id, carrier.id);

            // Finalizar el viaje
            const result = await completeTrip(
                trip.id,
                carrier.id
            );

            // Consultar el viaje después de finalizar la transacción
            const storedTrip = await Trip.findByPk(trip.id);

            expect(result.status).toBe("completed");

            expect(storedTrip?.status).toBe("completed");

            // Comprobar que no se han generado reservas
            const bookings = await Booking.count({
                where: { trip_id: trip.id }
            });

            expect(bookings).toBe(0);
        });
    });


    it("debe marcar como entregadas las reservas en tránsito y conservar los demás estados", async () => {

        await withTripFixture(async (fixture) => {

            const { trip, carrier } = fixture;

            // Crear reservas en diferentes estados
            const firstBooking = await createTestBooking(
                fixture,
                "confirmed"
            );

            const secondBooking = await createTestBooking(
                fixture,
                "confirmed"
            );

            const rejectedBooking = await createTestBooking(
                fixture,
                "rejected"
            );

            const cancelledBooking = await createTestBooking(
                fixture,
                "cancelled"
            );

            // Iniciar el viaje y sus reservas confirmadas
            await startTrip(trip.id, carrier.id);

            // Comprobar el estado anterior a la finalización
            await firstBooking.reload();
            await secondBooking.reload();

            expect(firstBooking.status).toBe("in_transit");
            expect(secondBooking.status).toBe("in_transit");

            // Finalizar el viaje
            await completeTrip(trip.id, carrier.id);

            // Recuperar los estados guardados en PostgreSQL
            await trip.reload();
            await firstBooking.reload();
            await secondBooking.reload();
            await rejectedBooking.reload();
            await cancelledBooking.reload();

            expect(trip.status).toBe("completed");

            expect(firstBooking.status).toBe("delivered");
            expect(secondBooking.status).toBe("delivered");

            // Las reservas rechazadas y canceladas no deben modificarse
            expect(rejectedBooking.status).toBe("rejected");
            expect(cancelledBooking.status).toBe("cancelled");

            // Conservar también el motivo de cancelación
            expect(cancelledBooking.cancel_description)
                .toBe("Cancelación de prueba");
        });
    });


    it("no debe modificar otros viajes ni sus reservas", async () => {

        await withTripPairFixture(async (fixture) => {

            const { trip, anotherTrip, carrier } = fixture;

            // Crear una reserva para cada viaje
            const booking = await createTestBooking(
                fixture,
                "confirmed"
            );

            const anotherBooking = await createTestBooking(fixture, "confirmed", { trip_id: anotherTrip.id });

            // Iniciar ambos viajes
            await startTrip(trip.id, carrier.id);
            await startTrip(anotherTrip.id, carrier.id);

            // Finalizar únicamente el primer viaje
            await completeTrip(trip.id, carrier.id);

            await trip.reload();
            await anotherTrip.reload();
            await booking.reload();
            await anotherBooking.reload();

            expect(trip.status).toBe("completed");
            expect(booking.status).toBe("delivered");

            // El otro viaje debe continuar en tránsito
            expect(anotherTrip.status).toBe("in_transit");
            expect(anotherBooking.status).toBe("in_transit");
        });
    });



    // ---------------------- FECHAS DEL VIAJE -------------------- //

    it("debe permitir finalizar un viaje antes de la llegada prevista", async () => {

        await withTripFixture(async ({ trip, carrier }) => {

            const now = Date.now();

            // Simular un viaje cuya llegada prevista todavía no ha llegado
            const departureAt = new Date(
                now - 60 * 60 * 1000
            );

            const arrivalAt = new Date(
                now + 60 * 60 * 1000
            );

            await trip.update({
                departure_at: departureAt,
                arrival_at: arrivalAt
            });

            await startTrip(trip.id, carrier.id);

            await completeTrip(trip.id, carrier.id);

            await trip.reload();

            expect(trip.status).toBe("completed");

            // Comprobar que no se modifican las fechas previstas
            expect(trip.departure_at.getTime())
                .toBe(departureAt.getTime());

            expect(trip.arrival_at.getTime())
                .toBe(arrivalAt.getTime());
        });
    });


    it("debe permitir finalizar un viaje después de la llegada prevista", async () => {

        await withTripFixture(async ({ trip, carrier }) => {

            const now = Date.now();

            // Simular un viaje cuya llegada prevista ya ha pasado
            const departureAt = new Date(
                now - 2 * 60 * 60 * 1000
            );

            const arrivalAt = new Date(
                now - 60 * 60 * 1000
            );

            await trip.update({
                departure_at: departureAt,
                arrival_at: arrivalAt
            });

            await startTrip(trip.id, carrier.id);

            await completeTrip(trip.id, carrier.id);

            await trip.reload();

            expect(trip.status).toBe("completed");

            // Comprobar que no se modifican las fechas previstas
            expect(trip.departure_at.getTime())
                .toBe(departureAt.getTime());

            expect(trip.arrival_at.getTime())
                .toBe(arrivalAt.getTime());
        });
    });



    // ---------------------- ESTADOS DEL VIAJE -------------------- //

    it.each([
        "published",
        "cancelled",
        "completed"
    ] as const)(
        "debe impedir finalizar un viaje en estado %s",
        async (status) => {

            await withTripFixture(async ({ trip, carrier }) => {

                // Preparar el estado inicial necesario para la prueba
                await trip.update({ status });

                await expect(
                    completeTrip(trip.id, carrier.id)
                ).rejects.toMatchObject({
                    status: 409,
                    message: "Solo se pueden finalizar viajes en tránsito"
                });

                await trip.reload();

                // Comprobar que el estado original no ha cambiado
                expect(trip.status).toBe(status);
            });
        }
    );



    // ---------------------- ROLLBACK -------------------- //

    it("debe revertir los cambios del viaje y sus reservas si falla la transacción", async () => {

        await withTripFixture(async (fixture) => {

            const { trip, carrier } = fixture;

            const booking = await createTestBooking(
                fixture,
                "confirmed"
            );

            await startTrip(trip.id, carrier.id);

            const error = new Error(
                "Error simulado al finalizar el viaje"
            );

            const hookName = "simulateTripCompletionError";


            // Provocar un error después de actualizar el viaje
            Trip.addHook(
                "afterUpdate",
                hookName,
                async (updatedTrip, options) => {

                    // Aplicar el error únicamente al viaje de prueba
                    if (updatedTrip.getDataValue("id") !== trip.id) {
                        return;
                    }

                    // Comprobar que existe una transacción
                    expect(options.transaction).toBeDefined();

                    // Consultar la reserva dentro de la misma transacción
                    const storedBooking = await Booking.findByPk(
                        booking.id,
                        { transaction: options.transaction }
                    );

                    // Comprobar que ambas actualizaciones se han realizado
                    expect(storedBooking?.status).toBe("delivered");

                    expect(updatedTrip.getDataValue("status"))
                        .toBe("completed");

                    // Provocar el rollback de toda la operación
                    throw error;
                }
            );


            try {

                await expect(
                    completeTrip(trip.id, carrier.id)
                ).rejects.toBe(error);

            } finally {

                // Eliminar el hook aunque falle la prueba
                Trip.removeHook("afterUpdate", hookName);
            }


            // Consultar nuevamente los datos después del rollback
            await trip.reload();
            await booking.reload();

            // Ambos estados deben recuperar sus valores anteriores
            expect(trip.status).toBe("in_transit");
            expect(booking.status).toBe("in_transit");
        });
    });



    // ---------------------- CONCURRENCIA -------------------- //

    it("debe mantener la consistencia ante dos finalizaciones simultáneas del mismo viaje", async () => {

        await withTripFixture(async (fixture) => {

            const { trip, carrier } = fixture;

            const booking = await createTestBooking(
                fixture,
                "confirmed"
            );

            await startTrip(trip.id, carrier.id);


            // Intentar finalizar el mismo viaje simultáneamente
            const results = await Promise.allSettled([
                completeTrip(trip.id, carrier.id),
                completeTrip(trip.id, carrier.id)
            ]);


            // Comprobar que únicamente una operación se ha completado
            const successfulOperations = results.filter(
                result => result.status === "fulfilled"
            );

            // La segunda operación debe haber sido rechazada
            const failedOperations = results.filter(
                result => result.status === "rejected"
            );

            expect(successfulOperations).toHaveLength(1);
            expect(failedOperations).toHaveLength(1);

            expect(failedOperations[0]?.reason)
                .toMatchObject({
                    status: 409,
                    message: "Solo se pueden finalizar viajes en tránsito"
                });


            // Comprobar la consistencia final de los datos
            await trip.reload();
            await booking.reload();

            expect(trip.status).toBe("completed");
            expect(booking.status).toBe("delivered");
        });
    });

});
