import { randomUUID } from "node:crypto";
import type { Transaction } from "sequelize";

import connection from "../../../src/config/db.ts";
import { User, Location, Trip, Booking } from "../../../src/models/models.ts";
import type { VerificationStatus } from "../../../src/models/user.model.ts";
import type { BookingStatus } from "../../../src/models/booking.model.ts";
import type { CreateTripBody } from "../../../src/types/trip.types.ts";
import { publishTrip } from "../../../src/services/trip.service.ts";


// ---------------------- TIPOS DE LOS DATOS DE PRUEBA -------------------- //

interface PublicationFixture {
    admin: User;
    carrier: User;
    body: CreateTripBody;
}

interface TripFixture extends PublicationFixture {
    client: User;
    trip: Trip;
}

interface TripPairFixture extends TripFixture {
    anotherTrip: Trip;
}

interface BookingOptions {
    trip_id?: number;
    volume_l?: number;
    weight_g?: number;
}


// ---------------------- PREPARACIÓN DE DATOS -------------------- //

// Crear un administrador, un transportista y los datos válidos de publicación.
async function createPublicationFixture(
    transaction: Transaction,
    verificationStatus: VerificationStatus = "verified"
): Promise<PublicationFixture> {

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

    const admin = await User.create({
        name: "Administrador de prueba",
        email: `test-admin-${randomUUID()}@example.com`,
        password_hash: "hash-de-prueba",
        company_name: null,
        role: "admin",
        verification_status: null,
        verified_by: null
    }, { transaction });

    const carrier = await User.create({
        name: "Transportista de prueba",
        email: `test-carrier-${randomUUID()}@example.com`,
        password_hash: "hash-de-prueba",
        company_name: "Transportes de prueba",
        role: "carrier",
        verification_status: verificationStatus,
        verified_by: verificationStatus === "pending" ? null : admin.id
    }, { transaction });

    const now = Date.now();

    const body: CreateTripBody = {
        origin_id: origin.id,
        destination_id: destination.id,
        pickup_point: "Almacén de prueba de Bilbao",
        delivery_point: "Almacén de prueba de Madrid",
        departure_at: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
        arrival_at: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
        capacity_l: 2500,
        capacity_g: 1200000,
        price_per_m3_cents: 3500,
        min_price_cents: 1500
    };

    return { admin, carrier, body };
}


// Añadir un cliente y un viaje publicado mediante el servicio real.
async function createTripFixture(transaction: Transaction): Promise<TripFixture> {

    const fixture = await createPublicationFixture(transaction);

    const client = await User.create({
        name: "Cliente de prueba",
        email: `test-client-${randomUUID()}@example.com`,
        password_hash: "hash-de-prueba",
        company_name: "Cliente de prueba",
        role: "client",
        verification_status: null,
        verified_by: null
    }, { transaction });

    const trip = await publishTrip(fixture.body, fixture.carrier.id, transaction);

    return { ...fixture, client, trip };
}


// Añadir un segundo viaje cuando se necesita comprobar el aislamiento.
async function createTripPairFixture(transaction: Transaction): Promise<TripPairFixture> {

    const fixture = await createTripFixture(transaction);

    const anotherTrip = await publishTrip({
        ...fixture.body,
        departure_at: new Date(
            fixture.trip.departure_at.getTime() + 48 * 60 * 60 * 1000
        ).toISOString(),
        arrival_at: new Date(
            fixture.trip.arrival_at.getTime() + 48 * 60 * 60 * 1000
        ).toISOString()
    }, fixture.carrier.id, transaction);

    return { ...fixture, anotherTrip };
}


// Crear una reserva real con los datos necesarios para cada prueba.
export async function createTestBooking(
    fixture: TripFixture,
    status: BookingStatus = "pending",
    options: BookingOptions = {}
): Promise<Booking> {

    return await Booking.create({
        trip_id: options.trip_id ?? fixture.trip.id,
        client_id: fixture.client.id,
        cargo_description: "Mercancía de prueba",
        volume_l: options.volume_l ?? 500,
        weight_g: options.weight_g ?? 200000,
        total_price_cents: 3000,
        status,
        cancel_description: status === "cancelled" ? "Cancelación de prueba" : null
    });
}


// ---------------------- LIMPIEZA DE DATOS -------------------- //

// Eliminar únicamente los datos del transportista y usuarios temporales.
// Buscar sus viajes también permite limpiar los creados durante una petición HTTP.
async function removeFixture(fixture: PublicationFixture & { client?: User }): Promise<void> {

    await connection.transaction(async (transaction) => {

        const trips = await Trip.findAll({
            attributes: ["id"],
            where: { carrier_id: fixture.carrier.id },
            transaction
        });

        const tripIds = trips.map(trip => trip.id);

        if (tripIds.length > 0) {

            // Eliminar antes las reservas por las restricciones de clave foránea.
            await Booking.destroy({
                where: { trip_id: tripIds },
                transaction
            });

            await Trip.destroy({
                where: { id: tripIds },
                transaction
            });
        }

        await User.destroy({
            where: { id: fixture.carrier.id },
            transaction
        });

        if (fixture.client) {
            await User.destroy({
                where: { id: fixture.client.id },
                transaction
            });
        }

        // El administrador debe eliminarse después del transportista revisado.
        await User.destroy({
            where: { id: fixture.admin.id },
            transaction
        });
    });
}


// ---------------------- EJECUCIÓN CON DATOS INDEPENDIENTES -------------------- //

// Para probar repositorios y servicios que aceptan una transacción externa,
// deshacer todos los cambios al terminar la prueba.
export async function withRolledBackPublicationFixture(
    callback: (fixture: PublicationFixture, transaction: Transaction) => Promise<void>
): Promise<void> {

    const transaction = await connection.transaction();

    try {

        const fixture = await createPublicationFixture(transaction);

        await callback(fixture, transaction);

    } finally {

        await transaction.rollback();
    }
}


// Las peticiones HTTP, las operaciones con transacciones propias y las pruebas
// concurrentes necesitan que sus datos iniciales estén confirmados en PostgreSQL.
async function withCommittedFixture<T extends PublicationFixture>(
    createFixture: (transaction: Transaction) => Promise<T>,
    callback: (fixture: T) => Promise<void>
): Promise<void> {

    const fixture = await connection.transaction(createFixture);

    try {

        await callback(fixture);

    } finally {

        await removeFixture(fixture);
    }
}


// Usuarios confirmados en BD, sin publicar ningún viaje todavía.
export async function withPublicationFixture(
    callback: (fixture: PublicationFixture) => Promise<void>,
    verificationStatus: VerificationStatus = "verified"
): Promise<void> {

    await withCommittedFixture(
        transaction => createPublicationFixture(transaction, verificationStatus),
        callback
    );
}


// Un viaje y un cliente.
export async function withTripFixture(
    callback: (fixture: TripFixture) => Promise<void>
): Promise<void> {

    await withCommittedFixture(createTripFixture, callback);
}


// Dos viajes para comprobar que una operación no afecta a otros.
export async function withTripPairFixture(
    callback: (fixture: TripPairFixture) => Promise<void>
): Promise<void> {

    await withCommittedFixture(createTripPairFixture, callback);
}
