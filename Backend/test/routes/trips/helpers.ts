import { vi } from "vitest";
import express from "express";
import type { Express } from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import type { Transaction } from "sequelize";

import tripRouter from "../../../src/routes/trip.routes.ts";
import { errorHandler } from "../../../src/middlewares/error.middleware.ts";

import { findUserAuthDataById } from "../../../src/repositories/auth.repository.ts";
import {
    findTripByIdForUpdate,
    updateTrip as updateTripInRepository,
    updateTripStatus
} from "../../../src/repositories/trip.repository.ts";

import { Trip } from "../../../src/models/models.ts";
import type { TripStatus } from "../../../src/models/trip.model.ts";
import type { UserRole, VerificationStatus } from "../../../src/models/user.model.ts";
import type { CreateTripBody } from "../../../src/types/trip.types.ts";
import { env } from "../../../src/config/env.ts";
import connection from "../../../src/config/db.ts";


// ---------------------- APLICACIÓN DE PRUEBA -------------------- //

// Utilizar el router real, incluyendo los middlewares, validadores,
// controladores y servicios. Solo se simulan las operaciones de BD.
function createTestApp(): Express {

    const app = express();

    app.use(express.json());
    app.use(cookieParser());
    app.use("/trips", tripRouter);
    app.use(errorHandler);

    return app;
}

export const app: Express = createTestApp();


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


// Construir un viaje independiente sin guardarlo en la BD.
function buildTestTrip(status: TripStatus = "published"): Trip {

    return Trip.build({
        ...validTripBody,
        id: tripId,
        carrier_id: carrierId,
        departure_at: new Date(validTripBody.departure_at),
        arrival_at: new Date(validTripBody.arrival_at),
        status,
        cancel_description: null,
        created_at: new Date(),
        updated_at: new Date()
    });
}

export const createdTrip: Trip = buildTestTrip();


// ---------------------- AUTENTICACIÓN -------------------- //

// Generar un JWT válido con la misma estructura que utiliza Auth.
export function createTestToken(userId: number): string {

    return jwt.sign(
        { _id: userId.toString() },
        env.JWT_SECRET,
        { expiresIn: "1h" }
    );
}


// Simular únicamente la consulta del middleware de autenticación.
export function mockAuthenticatedUser(
    role: UserRole,
    verificationStatus: VerificationStatus | null
): void {

    vi.mocked(findUserAuthDataById).mockResolvedValue({
        id: carrierId,
        role,
        verification_status: verificationStatus
    });
}


// ---------------------- TRANSACCIONES Y ACTUALIZACIONES -------------------- //

// Preparar una transacción simulada y un viaje independiente por prueba.
export function mockTripForUpdate(
    transaction: Transaction,
    status: TripStatus = "published"
): Trip {

    const trip = buildTestTrip(status);

    async function executeTransaction<T>(
        callback: (transaction: Transaction) => PromiseLike<T>
    ): Promise<T> {

        return await callback(transaction);
    }

    vi.spyOn(connection, "transaction").mockImplementation(
        executeTransaction as typeof connection.transaction
    );

    vi.mocked(findTripByIdForUpdate).mockResolvedValue(trip);

    // Ambas operaciones devuelven un viaje nuevo con los cambios aplicados.
    vi.mocked(updateTripInRepository).mockImplementation(async (currentTrip, data) =>
        Trip.build({
            ...currentTrip.get({ plain: true }),
            ...data
        })
    );

    vi.mocked(updateTripStatus).mockImplementation(async (currentTrip, data) =>
        Trip.build({
            ...currentTrip.get({ plain: true }),
            ...data
        })
    );

    return trip;
}
