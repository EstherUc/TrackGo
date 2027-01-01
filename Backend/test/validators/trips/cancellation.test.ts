import { describe, it, expect } from "vitest";
import express from "express";
import request from "supertest";
import type { RequestHandler } from "express";
import { matchedData } from "express-validator";

import { cancelTripValidator } from "../../../src/validators/trip.validator.ts";
import { validateRequest } from "../../../src/middlewares/validation.middleware.ts";
import { errorHandler } from "../../../src/middlewares/error.middleware.ts";

// ---------------------- CANCELACIÓN DE VIAJES -------------------- //

describe("Validador de cancelación de viajes", () => {

    // Crear una aplicación de prueba aislando el validador
    const app = express();

    app.use(express.json());

    // Crear un controlador simulado para devolver los datos validados
    const testController: RequestHandler = (req, res) => {

        const data = matchedData(req, {
            locations: ["body"]
        });

        res.status(200).json(data);
    };

    // Registrar la ruta de prueba de cancelación
    app.post(
        "/test/trips/cancel",
        cancelTripValidator,
        validateRequest,
        testController
    );

    app.use(errorHandler);

    // ---------------------- DATOS VÁLIDOS -------------------- //

    it("debe aceptar un motivo de cancelación válido", async () => {

        const response = await request(app)
            .post("/test/trips/cancel")
            .send({
                cancel_description: "Avería en el vehículo"
            });

        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            cancel_description: "Avería en el vehículo"
        });
    });

    it("debe eliminar los espacios de los extremos del motivo", async () => {

        const response = await request(app)
            .post("/test/trips/cancel")
            .send({
                cancel_description: "  Avería en el vehículo  "
            });

        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            cancel_description: "Avería en el vehículo"
        });
    });

    // ---------------------- CAMPO OBLIGATORIO -------------------- //

    it("debe rechazar una petición sin motivo de cancelación", async () => {

        const response = await request(app)
            .post("/test/trips/cancel")
            .send({});

        expect(response.status).toBe(400);

        expect(response.body).toEqual({
            error: "El motivo de la cancelación debe ser un texto"
        });
    });

    // ---------------------- TIPOS INVÁLIDOS -------------------- //

    it.each([
        { value: null },
        { value: 123 },
        { value: true },
        { value: [] },
        { value: {} },
        { value: ["Avería en el vehículo"] }
    ])(
        "debe rechazar un motivo que no sea un texto: $value",
        async ({ value }) => {

            const response = await request(app)
                .post("/test/trips/cancel")
                .send({
                    cancel_description: value
                });

            expect(response.status).toBe(400);

            expect(response.body).toEqual({
                error: "El motivo de la cancelación debe ser un texto"
            });
        }
    );

    // ---------------------- TEXTOS VACÍOS -------------------- //

    it.each([
        "",
        "   ",
        "\t\n"
    ])(
        "debe rechazar un motivo vacío o compuesto únicamente por espacios",
        async (value) => {

            const response = await request(app)
                .post("/test/trips/cancel")
                .send({
                    cancel_description: value
                });

            expect(response.status).toBe(400);

            expect(response.body).toEqual({
                error: "Debes introducir un motivo de la cancelación"
            });
        }
    );

    it("debe recuperar únicamente el motivo de cancelación validado", async () => {
        const response = await request(app)
            .post("/test/trips/cancel")
            .send({
                cancel_description: "   Avería en el vehículo   ",
                carrier_id: 99,
                status: "completed"
            });

        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            cancel_description: "Avería en el vehículo"
        });
    });

});
