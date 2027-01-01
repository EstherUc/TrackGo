import { describe, it, expect, beforeAll, afterAll } from "vitest";

import connection from "../../../src/config/db.ts";
import { Trip, Booking } from "../../../src/models/models.ts";
import { startTrip } from "../../../src/services/trip.service.ts";
import { confirm } from "../../../src/services/booking.service.ts";

import { withTripFixture, withTripPairFixture, createTestBooking } from "./fixtures.ts";


// ---------------------- TESTS DE INTEGRACIÓN -------------------- //

describe("Integración de inicio de viajes con PostgreSQL", () => {

    beforeAll(async () => {

        await connection.authenticate();
    });


    afterAll(async () => {

        await connection.close();
    });



    // ---------------------- INICIO CORRECTO -------------------- //

    it("debe iniciar un viaje sin reservas antes de la hora prevista de salida", async () => {

        await withTripFixture(async ({ trip, carrier }) => {

            // Conservar las fechas previstas del viaje
            const departureAt = trip.departure_at;
            const arrivalAt = trip.arrival_at;

            // Iniciar el viaje mediante el servicio real
            const result = await startTrip(trip.id, carrier.id);

            // Consultar nuevamente el viaje en PostgreSQL
            await trip.reload();

            expect(result.status).toBe("in_transit");
            expect(trip.status).toBe("in_transit");

            // Comprobar que se conserva el propietario
            expect(trip.carrier_id).toBe(carrier.id);

            // Comprobar que no se modifican las fechas previstas
            expect(trip.departure_at).toEqual(departureAt);
            expect(trip.arrival_at).toEqual(arrivalAt);
        });
    });


    it("debe actualizar las reservas pendientes y confirmadas sin modificar otras reservas", async () => {

        await withTripPairFixture(async (fixture) => {

            const { trip, carrier, anotherTrip } = fixture;

            // Crear reservas en diferentes estados
            const pendingBooking = await createTestBooking(
                fixture,
                "pending"
            );

            const confirmedBooking = await createTestBooking(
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

            // Crear reservas pertenecientes a otro viaje
            const anotherPendingBooking = await createTestBooking(fixture, "pending", { trip_id: anotherTrip.id });

            const anotherConfirmedBooking = await createTestBooking(fixture, "confirmed", { trip_id: anotherTrip.id });


            // Iniciar el viaje
            await startTrip(trip.id, carrier.id);


            // Consultar los datos almacenados en PostgreSQL
            await trip.reload();
            await pendingBooking.reload();
            await confirmedBooking.reload();
            await rejectedBooking.reload();
            await cancelledBooking.reload();
            await anotherTrip.reload();
            await anotherPendingBooking.reload();
            await anotherConfirmedBooking.reload();


            // Comprobar que el viaje ha comenzado
            expect(trip.status).toBe("in_transit");

            // Las pendientes pasan a rechazadas
            expect(pendingBooking.status).toBe("rejected");

            // Las confirmadas pasan a en tránsito
            expect(confirmedBooking.status).toBe("in_transit");

            // Las previamente rechazadas o canceladas
            // conservan su estado
            expect(rejectedBooking.status).toBe("rejected");
            expect(cancelledBooking.status).toBe("cancelled");
            expect(cancelledBooking.cancel_description).toBe("Cancelación de prueba");

            // Los demás viajes y sus reservas no se modifican
            expect(anotherTrip.status).toBe("published");
            expect(anotherPendingBooking.status).toBe("pending");
            expect(anotherConfirmedBooking.status).toBe("confirmed");
        });
    });



    // ---------------------- FECHAS DEL VIAJE -------------------- //

    it("debe permitir iniciar un viaje después de la hora prevista de salida", async () => {

        await withTripFixture(async (fixture) => {

            const { trip, carrier } = fixture;

            const booking = await createTestBooking(
                fixture,
                "confirmed"
            );

            // Simular que ha pasado la hora prevista de salida
            await trip.update({
                departure_at: new Date(
                    Date.now() - 60 * 60 * 1000
                )
            });

            const departureAt = trip.departure_at;


            // Iniciar el viaje
            await startTrip(trip.id, carrier.id);

            await trip.reload();
            await booking.reload();

            expect(trip.status).toBe("in_transit");
            expect(booking.status).toBe("in_transit");

            // Comprobar que se conserva la fecha prevista
            expect(trip.departure_at).toEqual(departureAt);
        });
    });



    // ---------------------- REGLAS DE NEGOCIO -------------------- //

    it.each([
        { tripStatus: "in_transit", bookingStatus: "in_transit" },
        { tripStatus: "completed", bookingStatus: "delivered" },
        { tripStatus: "cancelled", bookingStatus: "rejected" }
    ] as const)(
        "debe impedir iniciar un viaje en estado $tripStatus",
        async ({ tripStatus, bookingStatus }) => {

            await withTripFixture(async (fixture) => {

                const { trip, carrier } = fixture;

                // Simular el estado previo del viaje
                await trip.update({
                    status: tripStatus
                });

                const booking = await createTestBooking(
                    fixture,
                    bookingStatus
                );


                await expect(
                    startTrip(trip.id, carrier.id)
                ).rejects.toMatchObject({
                    name: "HttpError",
                    status: 409
                });


                await trip.reload();
                await booking.reload();

                // Comprobar que se conservan ambos estados
                expect(trip.status).toBe(tripStatus);
                expect(booking.status).toBe(bookingStatus);
            });
        }
    );



    // ---------------------- ROLLBACK DE LA TRANSACCIÓN -------------------- //

    it("debe deshacer todos los cambios si falla la operación después de actualizar el viaje", async () => {

        await withTripFixture(async (fixture) => {

            const { trip, carrier } = fixture;

            const pendingBooking = await createTestBooking(
                fixture,
                "pending"
            );

            const confirmedBooking = await createTestBooking(
                fixture,
                "confirmed"
            );


            // Preparar un error para provocar el rollback
            const error = new Error(
                "Error provocado después de iniciar el viaje"
            );

            const hookName = "simulateTripStartFailure";


            // Provocar un error después de la actualización real
            Trip.addHook("afterUpdate", hookName, async (
                updatedTrip,
                options
            ) => {

                // Asegurar que solo afecta al viaje de esta prueba
                if (updatedTrip.getDataValue("id") !== trip.id) {
                    return;
                }

                // Comprobar que existe una transacción
                expect(options.transaction).toBeDefined();

                // Consultar las reservas dentro de la misma transacción
                const pending = await Booking.findByPk(
                    pendingBooking.id,
                    { transaction: options.transaction }
                );

                const confirmed = await Booking.findByPk(
                    confirmedBooking.id,
                    { transaction: options.transaction }
                );

                // Comprobar los cambios antes del rollback
                expect(pending?.status).toBe("rejected");
                expect(confirmed?.status).toBe("in_transit");

                expect(updatedTrip.getDataValue("status"))
                    .toBe("in_transit");

                // Provocar el fallo antes de confirmar la transacción
                throw error;
            });


            try {

                await expect(
                    startTrip(trip.id, carrier.id)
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
            expect(pendingBooking.status).toBe("pending");
            expect(confirmedBooking.status).toBe("confirmed");
        });
    });



    // ---------------------- OPERACIONES CONCURRENTES -------------------- //

    it("debe mantener la consistencia al iniciar un viaje mientras se confirma una reserva", async () => {

        await withTripFixture(async (fixture) => {

            const { trip, carrier } = fixture;

            const booking = await createTestBooking(
                fixture,
                "pending"
            );


            // Ejecutar ambas operaciones concurrentemente
            const [startResult, confirmationResult] =
                await Promise.allSettled([

                    startTrip(trip.id, carrier.id),

                    confirm(booking.id, carrier.id)
                ]);


            // El inicio del viaje debe completarse correctamente
            expect(startResult.status).toBe("fulfilled");


            // Consultar el resultado final en PostgreSQL
            await trip.reload();
            await booking.reload();

            expect(trip.status).toBe("in_transit");


            if (confirmationResult.status === "fulfilled") {

                // Si la reserva se confirmó primero,
                // debe haber pasado posteriormente a en tránsito
                expect(booking.status).toBe("in_transit");

            } else {

                // Si el viaje se inició primero, la confirmación
                // debe devolver un conflicto
                expect(confirmationResult.reason).toMatchObject({
                    name: "HttpError",
                    status: 409
                });

                // La reserva pendiente debe haber sido rechazada
                expect(booking.status).toBe("rejected");
            }
        });
    });

});
