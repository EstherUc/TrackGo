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
    startTrip
} from "../../src/services/trip.service.ts";

import { confirm } from "../../src/services/booking.service.ts";



// ---------------------- DATOS DE PRUEBA -------------------- //

// Crear los datos necesarios para probar el inicio de viajes
async function createStartFixture() {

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


        // Crear otro viaje para comprobar que el inicio
        // no afecta a reservas pertenecientes a otros viajes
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
type StartFixture = Awaited<
    ReturnType<typeof createStartFixture>
>;


// Crear una reserva de prueba directamente en PostgreSQL
async function createTestBooking(
    fixture: StartFixture,
    status: BookingStatus = "pending",
    tripId: number = fixture.trip.id
) {

    return await Booking.create({
        trip_id: tripId,
        client_id: fixture.client.id,
        cargo_description: "Mercancía de prueba",
        volume_l: 500,
        weight_g: 200000,
        total_price_cents: 3000,
        status
    });
}


// Eliminar únicamente los datos creados durante la prueba
async function removeStartFixture(fixture: StartFixture) {

    await connection.transaction(async (transaction) => {

        const tripIds = [
            fixture.trip.id,
            fixture.anotherTrip.id
        ];

        // Eliminar primero las reservas por las claves foráneas
        await Booking.destroy({
            where: { trip_id: tripIds },
            transaction
        });

        // Eliminar los viajes de prueba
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

        // Eliminar el administrador después del transportista
        await User.destroy({
            where: { id: fixture.admin.id },
            transaction
        });
    });
}


// Ejecutar una prueba con datos independientes
async function withStartFixture(
    callback: (fixture: StartFixture) => Promise<void>
) {

    // Crear y confirmar los datos de prueba
    const fixture = await createStartFixture();

    try {

        await callback(fixture);

    } finally {

        // Eliminar los datos incluso si falla alguna comprobación
        await removeStartFixture(fixture);
    }
}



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

        await withStartFixture(async ({ trip, carrier }) => {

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

        await withStartFixture(async (fixture) => {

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
            const anotherPendingBooking = await createTestBooking(
                fixture,
                "pending",
                anotherTrip.id
            );

            const anotherConfirmedBooking = await createTestBooking(
                fixture,
                "confirmed",
                anotherTrip.id
            );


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

            // Los demás viajes y sus reservas no se modifican
            expect(anotherTrip.status).toBe("published");
            expect(anotherPendingBooking.status).toBe("pending");
            expect(anotherConfirmedBooking.status).toBe("confirmed");
        });
    });



    // ---------------------- FECHAS DEL VIAJE -------------------- //

    it("debe permitir iniciar un viaje después de la hora prevista de salida", async () => {

        await withStartFixture(async (fixture) => {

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

            await withStartFixture(async (fixture) => {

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

        await withStartFixture(async (fixture) => {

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

        await withStartFixture(async (fixture) => {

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