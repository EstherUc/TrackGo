import { vi } from "vitest";
import type { Transaction } from "sequelize";

import { Trip } from "../../../src/models/models.ts";
import type { TripStatus } from "../../../src/models/trip.model.ts";
import type { CreateTripBody, CreateTripData } from "../../../src/types/trip.types.ts";
import connection from "../../../src/config/db.ts";

import {
    findTripByIdForUpdate,
    updateTrip as updateTripInRepository,
    updateTripStatus
} from "../../../src/repositories/trip.repository.ts";

import {
    hasBookingsByTripId,
    hasConfirmedBookingsByTripId,
    getCommittedCapacityByTripId,
    getPendingBookingsByTripId,
    rejectBookingsByTripId,
    startTripBookings,
    completeTripBookings
} from "../../../src/services/booking.service.ts";


// ---------------------- DATOS COMUNES -------------------- //

export const carrierId = 2;
export const tripId = 100;
export const now = Date.now();

export const validTripBody: CreateTripBody = {
    origin_id: 1057,
    destination_id: 4455,
    pickup_point: "Almacén de Bilbao",
    delivery_point: "Almacén de Madrid",
    departure_at: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
    arrival_at: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
    capacity_l: 2500,
    capacity_g: 1200000,
    price_per_m3_cents: 3500,
    min_price_cents: 1500
};

export const expectedTripData: CreateTripData = {
    ...validTripBody,
    carrier_id: carrierId,
    departure_at: new Date(validTripBody.departure_at),
    arrival_at: new Date(validTripBody.arrival_at)
};

// Solicitudes pendientes utilizadas en las pruebas de edición
export const pendingBookings = [
    { id: 5, volume_l: 500, weight_g: 200000 },
    { id: 6, volume_l: 750, weight_g: 300000 }
];

// Construir una nueva instancia sin guardarla en la base de datos
export function buildTestTrip(status: TripStatus = "published") {

    return Trip.build({
        ...expectedTripData,
        id: tripId,
        status,
        cancel_description: null,
        created_at: new Date(),
        updated_at: new Date()
    });
}


// ---------------------- TRANSACCIONES -------------------- //

// Ejecutar el callback de una transacción sin realizar conexiones a PostgreSQL
function mockTransaction(transaction: Transaction) {

    async function executeTransaction<T>(
        callback: (transaction: Transaction) => PromiseLike<T>
    ): Promise<T> {
        return await callback(transaction);
    }

    vi.spyOn(connection, "transaction").mockImplementation(
        executeTransaction as typeof connection.transaction
    );
}

// Preparar una transacción y una nueva instancia para cada test
function setupTripUpdate(transaction: Transaction, status: TripStatus) {

    vi.resetAllMocks();
    mockTransaction(transaction);

    const trip = buildTestTrip(status);

    vi.mocked(findTripByIdForUpdate).mockResolvedValue(trip);

    return trip;
}


// ---------------------- EDICIÓN -------------------- //

export function setupEditionTest(transaction: Transaction) {

    const trip = setupTripUpdate(transaction, "published");

    // Por defecto, el viaje no tiene reservas ni capacidad comprometida
    vi.mocked(hasBookingsByTripId).mockResolvedValue(false);
    vi.mocked(hasConfirmedBookingsByTripId).mockResolvedValue(false);
    vi.mocked(getCommittedCapacityByTripId).mockResolvedValue({
        volume_l: 0,
        weight_g: 0
    });
    vi.mocked(getPendingBookingsByTripId).mockResolvedValue([]);
    vi.mocked(rejectBookingsByTripId).mockResolvedValue(0);

    // Construir la respuesta del repositorio con los cambios recibidos
    vi.mocked(updateTripInRepository).mockImplementation(async (currentTrip, data) => {

        return Trip.build({
            ...currentTrip.get({ plain: true }),
            ...data
        });
    });

    return trip;
}


// ---------------------- CAMBIOS DE ESTADO -------------------- //

export function setupTransitionTest(transaction: Transaction, status: TripStatus) {

    const trip = setupTripUpdate(transaction, status);

    // Simular el número de reservas afectadas por cada operación
    vi.mocked(rejectBookingsByTripId).mockResolvedValue(2);
    vi.mocked(startTripBookings).mockResolvedValue(2);
    vi.mocked(completeTripBookings).mockResolvedValue(2);

    // Utilizar el nuevo objeto de datos de updateTripStatus
    vi.mocked(updateTripStatus).mockImplementation(async (currentTrip, data) => {

        return Trip.build({
            ...currentTrip.get({ plain: true }),
            ...data
        });
    });

    return trip;
}
