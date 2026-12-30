import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";

import connection from "../../src/config/db.ts";

import {
    User,
    Location,
    Trip,
    Booking
} from "../../src/models/models.ts";

import type { BookingStatus } from "../../src/models/booking.model.ts";
import type { CreateTripBody } from "../../src/types/trip.types.ts";

import {
    publishTrip,
    startTrip,
    completeTrip
} from "../../src/services/trip.service.ts";



// ---------------------- DATOS DE PRUEBA -------------------- //

// Crear los datos necesarios para probar la finalización de viajes
async function createCompletionFixture() {

    return await connection.transaction(async (transaction) => {

        // Obtener los municipios mediante sus códigos INE
        const origin = await Location.findOne({
            where: { ine_code: "48020" },
            transaction
        });

        const destination = await Location.findOne({
            where: { ine_code: "28079" },
            transaction
        });

        if (!origin || !destination) {
            throw new Error("No se encuentran los municipios de prueba");
        }


        // Crear un administrador de prueba
        const admin = await User.create({
            name: "Administrador de prueba",
            email: `test-admin-${randomUUID()}@example.com`,
            password_hash: "hash-de-prueba",
            company_name: null,
            role: "admin",
            verification_status: null,
            verified_by: null
        }, { transaction });


        // Crear un transportista verificado
        const carrier = await User.create({
            name: "Transportista de prueba",
            email: `test-carrier-${randomUUID()}@example.com`,
            password_hash: "hash-de-prueba",
            company_name: "Transportes de prueba",
            role: "carrier",
            verification_status: "verified",
            verified_by: admin.id
        }, { transaction });


        // Crear un cliente de prueba
        const client = await User.create({
            name: "Cliente de prueba",
            email: `test-client-${randomUUID()}@example.com`,
            password_hash: "hash-de-prueba",
            company_name: "Cliente de prueba",
            role: "client",
            verification_status: null,
            verified_by: null
        }, { transaction });


        // Preparar los datos del viaje
        const now = Date.now();

        const body: CreateTripBody = {
            origin_id: origin.id,
            destination_id: destination.id,
            pickup_point: "Almacén de prueba de Bilbao",
            delivery_point: "Almacén de prueba de Madrid",
            departure_at: new Date(
                now + 24 * 60 * 60 * 1000
            ).toISOString(),
            arrival_at: new Date(
                now + 48 * 60 * 60 * 1000
            ).toISOString(),
            capacity_l: 2500,
            capacity_g: 1200000,
            price_per_m3_cents: 3500,
            min_price_cents: 1500
        };


        // Publicar el viaje mediante el servicio real
        const trip = await publishTrip(
            body,
            carrier.id,
            transaction
        );


        // Publicar otro viaje para comprobar que no se ve afectado
        const anotherTrip = await publishTrip({
            ...body,
            departure_at: new Date(
                now + 72 * 60 * 60 * 1000
            ).toISOString(),
            arrival_at: new Date(
                now + 96 * 60 * 60 * 1000
            ).toISOString()
        }, carrier.id, transaction);


        return {
            admin,
            carrier,
            client,
            trip,
            anotherTrip
        };
    });
}



// ---------------------- FUNCIONES AUXILIARES -------------------- //

// Tipo correspondiente a los datos de prueba
type CompletionFixture = Awaited<
    ReturnType<typeof createCompletionFixture>
>;


// Crear una reserva de prueba directamente en PostgreSQL
async function createTestBooking(
    fixture: CompletionFixture,
    status: BookingStatus = "confirmed",
    tripId: number = fixture.trip.id
) {

    return await Booking.create({
        trip_id: tripId,
        client_id: fixture.client.id,
        cargo_description: "Mercancía de prueba",
        volume_l: 500,
        weight_g: 200000,
        total_price_cents: 3000,
        status,
        cancel_description: status === "cancelled"
            ? "Cancelación de prueba"
            : null
    });
}


// Eliminar únicamente los datos creados durante la prueba
async function removeCompletionFixture(fixture: CompletionFixture) {

    await connection.transaction(async (transaction) => {

        const tripIds = [
            fixture.trip.id,
            fixture.anotherTrip.id
        ];

        // Eliminar primero las reservas por las restricciones de clave foránea
        await Booking.destroy({
            where: { trip_id: tripIds },
            transaction
        });

        // Eliminar los viajes
        await Trip.destroy({
            where: { id: tripIds },
            transaction
        });

        // Eliminar el transportista
        await User.destroy({
            where: { id: fixture.carrier.id },
            transaction
        });

        // Eliminar el cliente
        await User.destroy({
            where: { id: fixture.client.id },
            transaction
        });

        // Eliminar el administrador después del transportista verificado
        await User.destroy({
            where: { id: fixture.admin.id },
            transaction
        });
    });
}


// Ejecutar una prueba con datos independientes
async function withCompletionFixture(
    callback: (fixture: CompletionFixture) => Promise<void>
) {

    // Crear y confirmar los datos de prueba
    const fixture = await createCompletionFixture();

    try {

        // Ejecutar la prueba
        await callback(fixture);

    } finally {

        // Eliminar los datos incluso si falla alguna comprobación
        await removeCompletionFixture(fixture);
    }
}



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

        await withCompletionFixture(async ({ trip, carrier }) => {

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

        await withCompletionFixture(async (fixture) => {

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

        await withCompletionFixture(async (fixture) => {

            const { trip, anotherTrip, carrier } = fixture;

            // Crear una reserva para cada viaje
            const booking = await createTestBooking(
                fixture,
                "confirmed"
            );

            const anotherBooking = await createTestBooking(
                fixture,
                "confirmed",
                anotherTrip.id
            );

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

        await withCompletionFixture(async ({ trip, carrier }) => {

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

        await withCompletionFixture(async ({ trip, carrier }) => {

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

            await withCompletionFixture(async ({ trip, carrier }) => {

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

        await withCompletionFixture(async (fixture) => {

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

        await withCompletionFixture(async (fixture) => {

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