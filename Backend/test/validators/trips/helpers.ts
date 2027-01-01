import express from "express";
import { vi } from "vitest";
import type { RequestHandler } from "express";

import type { CreateTripBody } from "../../../src/types/trip.types.ts";
import { publishTripValidator, updateTripValidator } from "../../../src/validators/trip.validator.ts";
import { validateRequest } from "../../../src/middlewares/validation.middleware.ts";
import { errorHandler } from "../../../src/middlewares/error.middleware.ts";

// ---------------------- DATOS COMUNES DE PRUEBA -------------------- //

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

// ---------------------- APLICACIÓN DE PRUEBA -------------------- //

// Crear rutas de prueba independientes del backend real
export function createBodyValidationApp() {
    const app = express();
    app.use(express.json());

    // Devolver el body para comprobar las validaciones y sanitizaciones
    const testController = vi.fn<RequestHandler>((req, res) => {
        res.status(200).json(req.body);
    });

    app.post("/test/trips", publishTripValidator, validateRequest, testController);
    app.patch("/test/trips/:id", updateTripValidator, validateRequest, testController);
    app.use(errorHandler);

    return { app, testController };
}
