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

import { publishTrip, updateTrip } from "../../src/services/trip.service.ts";
import { confirm } from "../../src/services/booking.service.ts";



// ---------------------- DATOS DE PRUEBA -------------------- //

// Crear los datos necesarios para probar la edición de viajes
async function createEditionFixture() {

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

        return {
            admin,
            carrier,
            client,
            trip
        };
    });
}



// ---------------------- FUNCIONES AUXILIARES -------------------- //

// Tipo correspondiente a los datos de prueba
type EditionFixture = Awaited<
    ReturnType<typeof createEditionFixture>
>;


// Crear una reserva de prueba directamente en PostgreSQL
async function createTestBooking(
    fixture: EditionFixture,
    status: BookingStatus = "pending",
    volume: number = 750,
    weight: number = 300000
) {

    return await Booking.create({
        trip_id: fixture.trip.id,
        client_id: fixture.client.id,
        cargo_description: "Mercancía de prueba",
        volume_l: volume,
        weight_g: weight,
        total_price_cents: 3000,
        status
    });
}


// Eliminar únicamente los datos creados durante la prueba
async function removeEditionFixture(fixture: EditionFixture) {

    await connection.transaction(async (transaction) => {

        // Eliminar primero las reservas por las restricciones de clave foránea
        await Booking.destroy({
            where: { trip_id: fixture.trip.id },
            transaction
        });

        // Eliminar el viaje
        await Trip.destroy({
            where: { id: fixture.trip.id },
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
async function withEditionFixture(
    callback: (fixture: EditionFixture) => Promise<void>
) {

    // Crear y confirmar los datos de prueba
    const fixture = await createEditionFixture();

    try {

        // Ejecutar la prueba
        await callback(fixture);

    } finally {

        // Eliminar los datos incluso si falla alguna comprobación
        await removeEditionFixture(fixture);
    }
}



// ---------------------- TESTS DE INTEGRACIÓN -------------------- //

describe("Integración de edición de viajes con PostgreSQL", () => {

    beforeAll(async () => {

        await connection.authenticate();
    });


    afterAll(async () => {

        await connection.close();
    });



    // ---------------------- EDICIÓN CORRECTA -------------------- //

    it("debe actualizar un viaje y guardar los cambios en PostgreSQL", async () => {

        await withEditionFixture(async ({ trip, carrier }) => {

            const result = await updateTrip(trip.id, {
                capacity_l: 3000
            }, carrier.id);

            // Consultar el viaje después de finalizar la transacción
            const storedTrip = await Trip.findByPk(trip.id);

            expect(storedTrip?.capacity_l).toBe(3000);
            expect(storedTrip?.capacity_g).toBe(1200000);

            expect(result).toMatchObject({
                data: {
                    id: trip.id,
                    capacity_l: 3000
                },
                warnings: []
            });
        });
    });



    // ---------------------- BLOQUEO DE MUNICIPIOS Y TARIFAS -------------------- //

    it("debe impedir modificar el origen o destino si el viaje recibió solicitudes", async () => {

        await withEditionFixture(async (fixture) => {

            const { trip, carrier } = fixture;

            // Incluso una solicitud cancelada bloquea los municipios
            await createTestBooking(fixture, "cancelled");

            // Obtener un municipio diferente al origen y al destino actuales
            const newDestination = await Location.findOne({
                where: { ine_code: "08019" }
            });

            if (!newDestination) {
                throw new Error("No se encuentra el nuevo municipio de prueba");
            }

            await expect(
                updateTrip(trip.id, {
                    destination_id: newDestination.id
                }, carrier.id)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 409
            });

            const storedTrip = await Trip.findByPk(trip.id);

            // Comprobar que se conserva el destino original
            expect(storedTrip?.destination_id)
                .toBe(trip.destination_id);
        });
    });


    it("debe mantener las tarifas aunque todas las solicitudes estén rechazadas", async () => {

        await withEditionFixture(async (fixture) => {

            const { trip, carrier } = fixture;

            await createTestBooking(fixture, "rejected");

            await expect(
                updateTrip(trip.id, {
                    price_per_m3_cents: 4500,
                    min_price_cents: 2000
                }, carrier.id)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 409
            });

            const storedTrip = await Trip.findByPk(trip.id);

            expect(storedTrip?.price_per_m3_cents).toBe(3500);
            expect(storedTrip?.min_price_cents).toBe(1500);
        });
    });



    // ---------------------- CAPACIDAD COMPROMETIDA -------------------- //

    it("debe impedir reducir la capacidad por debajo de lo confirmado", async () => {

        await withEditionFixture(async (fixture) => {

            const { trip, carrier } = fixture;

            const booking = await createTestBooking(
                fixture,
                "confirmed",
                1500,
                800000
            );

            await expect(
                updateTrip(trip.id, {
                    capacity_l: 1000
                }, carrier.id)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 409
            });

            const storedTrip = await Trip.findByPk(trip.id);
            const storedBooking = await Booking.findByPk(booking.id);

            // Comprobar que no se ha modificado el viaje ni la reserva
            expect(storedTrip?.capacity_l).toBe(2500);
            expect(storedBooking?.status).toBe("confirmed");
        });
    });


    it("debe reducir la capacidad sin rechazar las solicitudes pendientes afectadas", async () => {

        await withEditionFixture(async (fixture) => {

            const { trip, carrier } = fixture;

            await createTestBooking(
                fixture,
                "confirmed",
                1500,
                800000
            );

            const pendingBooking = await createTestBooking(
                fixture,
                "pending",
                750,
                300000
            );

            const result = await updateTrip(trip.id, {
                capacity_l: 2000
            }, carrier.id);

            const storedTrip = await Trip.findByPk(trip.id);
            const storedBooking = await Booking.findByPk(
                pendingBooking.id
            );

            expect(storedTrip?.capacity_l).toBe(2000);

            // La reducción no debe rechazar la solicitud
            expect(storedBooking?.status).toBe("pending");

            expect(result).toMatchObject({
                warnings: [
                    {
                        code: "PENDING_BOOKINGS_WITH_INSUFFICIENT_CAPACITY",
                        booking_ids: [pendingBooking.id]
                    }
                ]
            });
        });
    });



    // ---------------------- CONFIRMACIÓN DEL RECHAZO -------------------- //

    it("debe mantener los datos hasta confirmar el rechazo y guardar posteriormente los cambios", async () => {

        await withEditionFixture(async (fixture) => {

            const { trip, carrier } = fixture;

            const pendingBooking = await createTestBooking(
                fixture,
                "pending"
            );

            const cancelledBooking = await createTestBooking(
                fixture,
                "cancelled"
            );


            // PRIMERA PETICIÓN: solicitar la edición
            const firstResult = await updateTrip(trip.id, {
                pickup_point: "Nuevo almacén"
            }, carrier.id);

            expect(firstResult).toMatchObject({
                requires_confirmation: true,
                booking_ids: [pendingBooking.id]
            });

            // Comprobar que la primera operación no modifica la BD
            const initialTrip = await Trip.findByPk(trip.id);
            const initialBooking = await Booking.findByPk(
                pendingBooking.id
            );

            expect(initialTrip?.pickup_point).toBe(trip.pickup_point);
            expect(initialBooking?.status).toBe("pending");


            // SEGUNDA PETICIÓN: confirmar la edición
            await updateTrip(trip.id, {
                pickup_point: "Nuevo almacén",
                confirm_pending_rejection_ids: [pendingBooking.id]
            }, carrier.id);

            // Consultar los datos almacenados
            const storedTrip = await Trip.findByPk(trip.id);

            const storedPendingBooking = await Booking.findByPk(
                pendingBooking.id
            );

            const storedCancelledBooking = await Booking.findByPk(
                cancelledBooking.id
            );

            // Comprobar que se han guardado todos los cambios
            expect(storedTrip?.pickup_point).toBe("Nuevo almacén");

            expect(storedPendingBooking?.status).toBe("rejected");

            // Las reservas previamente canceladas conservan su estado
            expect(storedCancelledBooking?.status).toBe("cancelled");
        });
    });



    // ---------------------- ROLLBACK DE LA TRANSACCIÓN -------------------- //

    it("debe deshacer todos los cambios si falla la operación después de actualizar el viaje", async () => {

        await withEditionFixture(async (fixture) => {

            const { trip, carrier } = fixture;

            const pendingBooking = await createTestBooking(
                fixture,
                "pending"
            );

            // Preparar un error que provocará el rollback de la transacción
            const error = new Error(
                "Error provocado después de actualizar el viaje"
            );

            const hookName = "simulateTripEditionFailure";


            // Provocar un error después de ejecutar la actualización real
            Trip.addHook("afterUpdate", hookName, async (
                updatedTrip,
                options
            ) => {

                if (updatedTrip.getDataValue("id") !== trip.id) {
                    return;
                }

                // Comprobar que la reserva ha sido rechazada
                // dentro de la misma transacción
                const booking = await Booking.findByPk(
                    pendingBooking.id,
                    { transaction: options.transaction }
                );

                expect(booking?.status).toBe("rejected");

                expect(updatedTrip.getDataValue("pickup_point"))
                    .toBe("Nuevo almacén");

                // Provocar el fallo antes de confirmar la transacción
                throw error;
            });


            try {

                await expect(
                    updateTrip(trip.id, {
                        pickup_point: "Nuevo almacén",
                        confirm_pending_rejection_ids: [
                            pendingBooking.id
                        ]
                    }, carrier.id)
                ).rejects.toBe(error);

            } finally {

                // Eliminar el hook para no afectar a otros tests
                Trip.removeHook("afterUpdate", hookName);
            }


            // Consultar PostgreSQL después del rollback
            const storedTrip = await Trip.findByPk(trip.id);

            const storedBooking = await Booking.findByPk(
                pendingBooking.id
            );

            // Ambas operaciones deben haberse deshecho
            expect(storedTrip?.pickup_point)
                .toBe(trip.pickup_point);

            expect(storedBooking?.status).toBe("pending");
        });
    });



    // ---------------------- OPERACIONES CONCURRENTES -------------------- //

    it("debe impedir que una confirmación concurrente deje la capacidad comprometida por encima de la ofrecida", async () => {

        await withEditionFixture(async (fixture) => {

            const { trip, carrier } = fixture;

            const pendingBooking = await createTestBooking(
                fixture,
                "pending",
                1500,
                800000
            );


            // Ejecutar ambas operaciones concurrentemente
            const results = await Promise.allSettled([

                updateTrip(trip.id, {
                    capacity_l: 1000
                }, carrier.id),

                confirm(pendingBooking.id, carrier.id)
            ]);


            // Solo una de las dos operaciones puede completarse
            expect(
                results.filter(result => result.status === "fulfilled")
            ).toHaveLength(1);

            expect(
                results.filter(result => result.status === "rejected")
            ).toHaveLength(1);

            // La operación rechazada debe producir un conflicto
            expect(
                results.find(result => result.status === "rejected")
            ).toMatchObject({
                status: "rejected",
                reason: {
                    name: "HttpError",
                    status: 409
                }
            });


            // Consultar el resultado final en PostgreSQL
            const storedTrip = await Trip.findByPk(trip.id);

            const storedBooking = await Booking.findByPk(
                pendingBooking.id
            );

            if (storedBooking?.status === "confirmed") {

                // Si se confirmó primero, no puede reducirse la capacidad
                expect(storedTrip?.capacity_l).toBe(2500);

            } else {

                // Si se redujo primero, la reserva debe seguir pendiente
                expect(storedBooking?.status).toBe("pending");
                expect(storedTrip?.capacity_l).toBe(1000);
            }
        });
    });

});