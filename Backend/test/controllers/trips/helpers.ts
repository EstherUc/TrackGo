import express from "express";
import type { Express } from "express";
import { body } from "express-validator";

import {
    publishTripController,
    getMyTripsController,
    updateTripController,
    cancelTripController,
    startTripController,
    completeTripController
} from "../../../src/controllers/trip.controller.ts";

import {
    publishTripValidator,
    myTripsValidator,
    cancelTripValidator
} from "../../../src/validators/trip.validator.ts";

import { validateRequest } from "../../../src/middlewares/validation.middleware.ts";
import { errorHandler } from "../../../src/middlewares/error.middleware.ts";

import type { CreateTripBody } from "../../../src/types/trip.types.ts";
import { Trip } from "../../../src/models/models.ts";


// ---------------------- DATOS COMUNES -------------------- //

export const carrierId = 2;
export const tripId = 100;

export const invalidUserIds: { value: unknown }[] = [
    { value: undefined },
    { value: null },
    { value: "2" },
    { value: 0 },
    { value: -1 },
    { value: 2.5 }
];

export const validTripBody: CreateTripBody = {
    origin_id: 1057,
    destination_id: 4455,
    pickup_point: "Almacén de Bilbao",
    delivery_point: "Almacén de Madrid",
    departure_at: "2027-01-12T07:00:00.000Z",
    arrival_at: "2027-01-12T12:30:00.000Z",
    capacity_l: 2500,
    capacity_g: 1200000,
    price_per_m3_cents: 3500,
    min_price_cents: 1500
};

export const createdTrip: Trip = Trip.build({
    ...validTripBody,
    id: tripId,
    carrier_id: carrierId,
    departure_at: new Date(validTripBody.departure_at),
    arrival_at: new Date(validTripBody.arrival_at),
    status: "published",
    cancel_description: null,
    created_at: new Date(),
    updated_at: new Date()
});


// ---------------------- APLICACIÓN DE PRUEBA -------------------- //

// Aislar los controladores de la autenticación real y del servicio
export function createTestApp(user?: { id?: unknown }): Express {

    const app = express();

    app.use(express.json());

    // Simular el usuario que incorporaría el middleware de autenticación
    if (user !== undefined) {
        app.use((req, _res, next) => {
            Object.assign(req, { user });
            next();
        });
    }

    // Publicación: utilizar el validador real para alimentar matchedData
    app.post(
        "/test/trips",
        publishTripValidator,
        validateRequest,
        publishTripController
    );

    // Consulta: utilizar los filtros validados y convertidos a sus tipos
    app.get(
        "/test/trips/my-trips",
        myTripsValidator,
        validateRequest,
        getMyTripsController
    );

    // Edición: simular exclusivamente las validaciones de los campos.
    // No incluir la comprobación global del body que rechaza campos protegidos.
    // Así comprobamos que matchedData también los excluye en el controlador.
    // El validador completo y los permisos se comprueban en los tests de rutas.
    app.patch(
        "/test/trips/:id",
        body("capacity_l").optional().isInt({ min: 1 }),
        body("capacity_g").optional().isInt({ min: 1 }),
        body("pickup_point").optional().isString().bail().trim(),
        body("confirm_pending_rejection_ids").optional().isArray({ min: 1 }),
        validateRequest,
        updateTripController
    );

    // Cancelación: validar y normalizar el motivo
    app.post(
        "/test/trips/:id/cancel",
        cancelTripValidator,
        validateRequest,
        cancelTripController
    );

    app.post("/test/trips/:id/start", startTripController);
    app.post("/test/trips/:id/complete", completeTripController);

    app.use(errorHandler);

    return app;
}
