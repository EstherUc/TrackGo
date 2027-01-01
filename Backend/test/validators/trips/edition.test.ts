import { describe, it, expect, beforeEach } from "vitest";
import request from "supertest";

import { createBodyValidationApp, validTripBody } from "./helpers.ts";

const { app, testController } = createBodyValidationApp();

// ---------------------- EDICIÓN DE VIAJES -------------------- //

describe("Validator de edición de viajes", () => {

    const tripId = 21;
    const url = `/test/trips/${tripId}`;

    beforeEach(() => {

        // Limpiar las llamadas del controlador antes de cada test
        testController.mockClear();
    });

    // ---------------------- ACTUALIZACIONES VÁLIDAS -------------------- //

    // Comprobar que todos los campos se pueden enviar individualmente
    it.each(Object.entries(validTripBody))(
        "debe permitir modificar únicamente el campo %s",
        async (field, value) => {

            // Preparar una actualización con un único campo
            const tripBody = {
                [field]: value
            };

            // Realizar la petición
            const response = await request(app)
                .patch(url)
                .send(tripBody);

            // Comprobar que se permite la actualización parcial
            expect(response.status).toBe(200);
            expect(response.body).toEqual(tripBody);

            // Comprobar que se ha ejecutado el controlador
            expect(testController).toHaveBeenCalledTimes(1);
        }
    );

    it("debe permitir modificar varios campos simultáneamente", async () => {

        const response = await request(app)
            .patch(url)
            .send(validTripBody);

        expect(response.status).toBe(200);
        expect(response.body).toEqual(validTripBody);
        expect(testController).toHaveBeenCalledTimes(1);
    });

    it("debe eliminar los espacios de los puntos de recogida y entrega", async () => {

        const response = await request(app)
            .patch(url)
            .send({
                pickup_point: "   Nuevo almacén de Bilbao   ",
                delivery_point: "   Nuevo almacén de Madrid   "
            });

        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            pickup_point: "Nuevo almacén de Bilbao",
            delivery_point: "Nuevo almacén de Madrid"
        });

        expect(testController).toHaveBeenCalledTimes(1);
    });

    it("debe permitir modificar el precio mínimo a cero", async () => {

        const response = await request(app)
            .patch(url)
            .send({
                min_price_cents: 0
            });

        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            min_price_cents: 0
        });

        expect(testController).toHaveBeenCalledTimes(1);
    });

    // ---------------------- IDENTIFICADOR DEL VIAJE -------------------- //

    it.each([
        "0",
        "-1",
        "1.5",
        "abc",
        "2147483648"
    ])(
        "debe devolver 400 si el identificador del viaje es %s",
        async (invalidId) => {

            // Realizar una petición con un identificador incorrecto
            const response = await request(app)
                .patch(`/test/trips/${invalidId}`)
                .send({
                    capacity_l: 3500
                });

            expect(response.status).toBe(400);

            expect(response.body).toEqual({
                error: "El identificador del viaje debe ser un entero positivo válido"
            });

            expect(testController).not.toHaveBeenCalled();
        }
    );

    // ---------------------- VALIDACIÓN DEL BODY -------------------- //

    it("debe devolver 400 cuando el body está vacío", async () => {

        const response = await request(app)
            .patch(url)
            .send({});

        expect(response.status).toBe(400);

        expect(response.body).toEqual({
            error: "Debes indicar al menos un campo para modificar"
        });

        expect(testController).not.toHaveBeenCalled();
    });

    it("debe devolver 400 cuando no se envía un body", async () => {

        const response = await request(app)
            .patch(url);

        expect(response.status).toBe(400);

        expect(response.body).toEqual({
            error: expect.any(String)
        });

        expect(testController).not.toHaveBeenCalled();
    });

    it("debe devolver 400 cuando el body es un array", async () => {

        const response = await request(app)
            .patch(url)
            .set("Content-Type", "application/json")
            .send('[{"capacity_l": 3500}]');

        expect(response.status).toBe(400);

        expect(response.body).toEqual({
            error: "El cuerpo de la petición debe ser un objeto JSON"
        });

        expect(testController).not.toHaveBeenCalled();
    });

    // ---------------------- CAMPOS NO EDITABLES -------------------- //

    it.each([
        { field: "id", value: 30 },
        { field: "carrier_id", value: 5 },
        { field: "status", value: "completed" },
        { field: "cancel_description", value: "Avería en el vehículo" },
        { field: "created_at", value: "2027-01-01T10:00:00Z" },
        { field: "updated_at", value: "2027-01-01T10:00:00Z" },
        { field: "unknown_field", value: "Prueba" }
    ])(
        "debe impedir modificar el campo $field",
        async ({ field, value }) => {

            const response = await request(app)
                .patch(url)
                .send({
                    [field]: value
                });

            expect(response.status).toBe(400);

            expect(response.body).toEqual({
                error: "La petición contiene campos que no se pueden modificar"
            });

            expect(testController).not.toHaveBeenCalled();
        }
    );

    it("debe rechazar una petición que combina campos editables y no editables", async () => {

        const response = await request(app)
            .patch(url)
            .send({
                capacity_l: 3500,
                status: "completed"
            });

        expect(response.status).toBe(400);

        expect(response.body).toEqual({
            error: "La petición contiene campos que no se pueden modificar"
        });

        expect(testController).not.toHaveBeenCalled();
    });

    // ---------------------- VALORES INCORRECTOS -------------------- //

    // Comprobar que los campos opcionales se validan cuando se envían
    it.each([
        { field: "origin_id", value: 0 },
        { field: "destination_id", value: "4455" },
        { field: "capacity_l", value: "3500" },
        { field: "capacity_l", value: null },
        { field: "capacity_l", value: 0 },
        { field: "capacity_g", value: 2.5 },
        { field: "capacity_g", value: 2_147_483_648 },
        { field: "capacity_g", value: [1500000] },
        { field: "price_per_m3_cents", value: 0 },
        { field: "min_price_cents", value: -1 },
        { field: "pickup_point", value: "   " },
        { field: "delivery_point", value: 123 },
        { field: "departure_at", value: "2027-01-12T07:00:00" },
        { field: "arrival_at", value: "2027-02-30T12:30:00Z" },
        { field: "arrival_at", value: null }
    ])(
        "debe devolver 400 si $field contiene un valor incorrecto",
        async ({ field, value }) => {

            // Enviar únicamente el campo con un valor inválido
            const response = await request(app)
                .patch(url)
                .send({
                    [field]: value
                });

            expect(response.status).toBe(400);

            expect(response.body).toEqual({
                error: expect.any(String)
            });

            expect(testController).not.toHaveBeenCalled();
        }
    );

    // ---------------------- INDEPENDENCIA DE VALIDACIONES -------------------- //

    it("debe mantener los campos obligatorios en la publicación de viajes", async () => {

        // Comprobar que la edición permite enviar un único campo
        const updateResponse = await request(app)
            .patch(url)
            .send({
                capacity_l: 3500
            });

        expect(updateResponse.status).toBe(200);

        // Limpiar las llamadas anteriores del controlador
        testController.mockClear();

        // Intentar publicar un viaje con los mismos datos incompletos
        const publishResponse = await request(app)
            .post("/test/trips")
            .send({
                capacity_l: 3500
            });

        // Comprobar que los campos siguen siendo obligatorios al publicar
        expect(publishResponse.status).toBe(400);
        expect(testController).not.toHaveBeenCalled();
    });

    // ---------------------- CONFIRMACIÓN DEL RECHAZO DE SOLICITUDES -------------------- //

    // Comprobar que se aceptan identificadores válidos
    it.each([
        { ids: [5] },
        { ids: [5, 6, 7] },
        { ids: [1, 2_147_483_647] }
    ])(
        "debe aceptar la confirmación con los identificadores $ids",
        async ({ ids }) => {

            const tripBody = {
                departure_at: validTripBody.departure_at,
                confirm_pending_rejection_ids: ids
            };

            // Realizar una petición de edición con confirmación
            const response = await request(app)
                .patch(url)
                .send(tripBody);

            // Comprobar que se acepta la petición
            expect(response.status).toBe(200);

            // Comprobar que se conservan los datos recibidos
            expect(response.body).toEqual(tripBody);

            expect(testController).toHaveBeenCalledTimes(1);
        }
    );

    // Comprobar que no es suficiente enviar únicamente la confirmación
    it("debe rechazar una confirmación sin campos para modificar", async () => {

        const response = await request(app)
            .patch(url)
            .send({
                confirm_pending_rejection_ids: [5, 6]
            });

        expect(response.status).toBe(400);

        expect(response.body).toEqual({
            error: "Debes indicar al menos un campo para modificar"
        });

        expect(testController).not.toHaveBeenCalled();
    });

    // ---------------------- FORMATOS DE CONFIRMACIÓN INCORRECTOS -------------------- //

    // Comprobar que la confirmación es un array no vacío
    it.each([
        { value: null },
        { value: true },
        { value: 5 },
        { value: "5" },
        { value: { id: 5 } },
        { value: [] }
    ])(
        "debe rechazar un formato de confirmación incorrecto: $value",
        async ({ value }) => {

            const response = await request(app)
                .patch(url)
                .send({
                    departure_at: validTripBody.departure_at,
                    confirm_pending_rejection_ids: value
                });

            expect(response.status).toBe(400);

            expect(response.body).toEqual({
                error: "La confirmación debe contener una lista de identificadores de reservas"
            });

            expect(testController).not.toHaveBeenCalled();
        }
    );

    // ---------------------- IDENTIFICADORES DE RESERVAS INCORRECTOS -------------------- //

    // Comprobar que todos los identificadores son enteros positivos válidos
    it.each([
        { ids: [0] },
        { ids: [-5] },
        { ids: [2.5] },
        { ids: ["5"] },
        { ids: [null] },
        { ids: [true] },
        { ids: [{ id: 5 }] },
        { ids: [[5]] },
        { ids: [2_147_483_648] },
        { ids: [5, 0] },
        { ids: [5, 5] }
    ])(
        "debe rechazar identificadores de reservas incorrectos: $ids",
        async ({ ids }) => {

            const response = await request(app)
                .patch(url)
                .send({
                    departure_at: validTripBody.departure_at,
                    confirm_pending_rejection_ids: ids
                });

            expect(response.status).toBe(400);

            expect(response.body).toEqual({
                error: "Los identificadores de las reservas deben ser enteros positivos válidos y no estar repetidos"
            });

            expect(testController).not.toHaveBeenCalled();
        }
    );

    // ---------------------- SEGURIDAD DE LA CONFIRMACIÓN -------------------- //

    it("no debe permitir modificar campos protegidos aunque se confirme el rechazo", async () => {

        const response = await request(app)
            .patch(url)
            .send({
                departure_at: validTripBody.departure_at,
                confirm_pending_rejection_ids: [5, 6],
                status: "completed"
            });

        expect(response.status).toBe(400);

        expect(response.body).toEqual({
            error: "La petición contiene campos que no se pueden modificar"
        });

        expect(testController).not.toHaveBeenCalled();
    });

    it("no debe permitir añadir un motivo de cancelación mediante la edición", async () => {
        const response = await request(app)
            .patch(url)
            .send({
                departure_at: validTripBody.departure_at,
                confirm_pending_rejection_ids: [5, 6],
                cancel_description: "Avería en el vehículo"
            });

        expect(response.status).toBe(400);
        expect(response.body).toEqual({
            error: "La petición contiene campos que no se pueden modificar"
        });
        expect(testController).not.toHaveBeenCalled();
    });

});
