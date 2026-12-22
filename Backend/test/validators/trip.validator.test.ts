import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

import type { RequestHandler } from "express";
import type { CreateTripBody } from "../../src/types/trip.types.ts";

import { publishTripValidator } from "../../src/validators/trip.validator.ts";
import { validateRequest } from "../../src/middlewares/validation.middleware.ts";
import { errorHandler } from "../../src/middlewares/error.middleware.ts";


// ---------------------- APLICACIÓN DE PRUEBA -------------------- //

// Crear una aplicación Express independiente del backend real
const app = express();

// Permitir recibir peticiones con cuerpo JSON
app.use(express.json());

// Crear un controlador simulado para comprobar si se ejecuta
const testController = vi.fn<RequestHandler>((req, res) => {

    // Devolver los datos recibidos después de las validaciones
    res.status(200).json(req.body);
});

// Registrar la ruta de prueba con los validadores y middlewares reales
app.post(
    "/test/trips",
    publishTripValidator,
    validateRequest,
    testController
);

// Registrar el middleware centralizado de errores
app.use(errorHandler);


// ---------------------- DATOS DE PRUEBA -------------------- //

// Datos válidos para publicar un viaje
const validTripBody: CreateTripBody = {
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



// ---------------------- TESTS DE VALIDACIÓN -------------------- //

describe("Validator de publicación de viajes", () => {

    beforeEach(() => {

        // Limpiar las llamadas del controlador antes de cada test
        testController.mockClear();
    });


    it("debe permitir continuar cuando todos los datos son válidos", async () => {

        // Realizar una petición con datos válidos
        const response = await request(app)
            .post("/test/trips")
            .send(validTripBody);

        // Comprobar que la petición se ha realizado correctamente
        expect(response.status).toBe(200);

        // Comprobar que el controlador recibe los datos correctos
        expect(response.body).toEqual(validTripBody);

        // Comprobar que el controlador se ha ejecutado una sola vez
        expect(testController).toHaveBeenCalledTimes(1);
    });



    it("debe eliminar los espacios de los puntos de recogida y entrega", async () => {

        // Preparar los datos con espacios innecesarios
        const tripBody: CreateTripBody = {
            ...validTripBody,
            pickup_point: "   Almacén de Bilbao   ",
            delivery_point: "   Almacén de Madrid   "
        };

        // Enviar los datos al validator
        const response = await request(app)
            .post("/test/trips")
            .send(tripBody);

        // Comprobar que los datos son válidos
        expect(response.status).toBe(200);

        // Comprobar que se han eliminado los espacios
        expect(response.body.pickup_point).toBe("Almacén de Bilbao");
        expect(response.body.delivery_point).toBe("Almacén de Madrid");

        // Comprobar que el controlador se ha ejecutado
        expect(testController).toHaveBeenCalledTimes(1);
    });



    it("debe devolver 400 si falta el municipio de origen", async () => {

        // Copiar los datos válidos permitiendo que falten propiedades
        const incompleteTripBody: Partial<CreateTripBody> = {
            ...validTripBody
        };

        // Eliminar el identificador del municipio de origen
        delete incompleteTripBody.origin_id;

        // Realizar una petición con datos incompletos
        const response = await request(app)
            .post("/test/trips")
            .send(incompleteTripBody);

        // Comprobar que se devuelve un error de validación
        expect(response.status).toBe(400);

        // Comprobar el formato y mensaje del error
        expect(response.body).toEqual({
            error: "El identificador del municipio de origen debe ser un número"
        });

        // Comprobar que no se ha ejecutado el controlador
        expect(testController).not.toHaveBeenCalled();
    });


    // ---------------------- VALIDACIÓN DE CAMPOS NUMÉRICOS -------------------- //

    it.each([
        "origin_id",
        "destination_id",
        "capacity_l",
        "capacity_g",
        "price_per_m3_cents",
        "min_price_cents"
    ] as const)(
        "debe devolver 400 si el campo %s recibe una cadena de texto",
        async (field) => {

            // Sustituir un valor numérico por una cadena
            const invalidTripBody = {
                ...validTripBody,
                [field]: "123"
            };

            // Realizar la petición con los datos incorrectos
            const response = await request(app)
                .post("/test/trips")
                .send(invalidTripBody);

            // Comprobar el código y formato del error
            expect(response.status).toBe(400);
            expect(response.body).toEqual({
                error: expect.any(String)
            });

            // Comprobar que no se ha ejecutado el controlador
            expect(testController).not.toHaveBeenCalled();
        }
    );


    // ---------------------- VALIDACIÓN DE RANGOS -------------------- //

    it.each([
        { field: "origin_id", value: 0 },
        { field: "destination_id", value: -1 },
        { field: "capacity_l", value: 0 },
        { field: "capacity_g", value: 0 },
        { field: "price_per_m3_cents", value: 0 },
        { field: "min_price_cents", value: -1 },
        { field: "capacity_l", value: 2.5 },
        { field: "capacity_g", value: 2_147_483_648 }
    ])(
        "debe devolver 400 si $field tiene el valor $value",
        async ({ field, value }) => {

            // Sustituir el campo por un valor fuera del rango permitido
            const invalidTripBody = {
                ...validTripBody,
                [field]: value
            };

            // Realizar la petición
            const response = await request(app)
                .post("/test/trips")
                .send(invalidTripBody);

            // Comprobar el código y formato del error
            expect(response.status).toBe(400);
            expect(response.body).toEqual({
                error: expect.any(String)
            });

            // Comprobar que no se ha ejecutado el controlador
            expect(testController).not.toHaveBeenCalled();
        }
    );


    // ---------------------- VALIDACIÓN DE TIPOS INCORRECTOS -------------------- //

    it.each([
        { field: "origin_id", value: [1057] },
        { field: "capacity_l", value: null }
    ])(
        "debe devolver 400 si $field recibe un tipo incorrecto",
        async ({ field, value }) => {

            // Preparar los datos con un tipo incorrecto
            const invalidTripBody = {
                ...validTripBody,
                [field]: value
            };

            // Realizar la petición
            const response = await request(app)
                .post("/test/trips")
                .send(invalidTripBody);

            // Comprobar el código y formato del error
            expect(response.status).toBe(400);
            expect(response.body).toEqual({
                error: expect.any(String)
            });

            // Comprobar que no se ha ejecutado el controlador
            expect(testController).not.toHaveBeenCalled();
        }
    );


    it("debe permitir un precio mínimo por reserva igual a cero", async () => {

        // Preparar un viaje sin importe mínimo por reserva
        const tripBody: CreateTripBody = {
            ...validTripBody,
            min_price_cents: 0
        };

        // Realizar la petición
        const response = await request(app)
            .post("/test/trips")
            .send(tripBody);

        // Comprobar que los datos son válidos
        expect(response.status).toBe(200);

        // Comprobar que se conserva el valor cero
        expect(response.body.min_price_cents).toBe(0);

        // Comprobar que se ha ejecutado el controlador
        expect(testController).toHaveBeenCalledTimes(1);
    });


    // ---------------------- VALIDACIÓN DE CAMPOS DE TEXTO -------------------- //

    it.each([
        { field: "pickup_point", value: "" },
        { field: "pickup_point", value: "   " },
        { field: "pickup_point", value: 123 },
        { field: "delivery_point", value: "" },
        { field: "delivery_point", value: "   " },
        { field: "delivery_point", value: 123 }
    ])(
        "debe devolver 400 si $field contiene un valor incorrecto",
        async ({ field, value }) => {

            // Sustituir el campo por un valor incorrecto
            const invalidTripBody = {
                ...validTripBody,
                [field]: value
            };

            // Realizar la petición
            const response = await request(app)
                .post("/test/trips")
                .send(invalidTripBody);

            // Comprobar el código y formato del error
            expect(response.status).toBe(400);
            expect(response.body).toEqual({
                error: expect.any(String)
            });

            // Comprobar que no se ha ejecutado el controlador
            expect(testController).not.toHaveBeenCalled();
        }
    );


    // ---------------------- VALIDACIÓN DEL FORMATO DE FECHAS -------------------- //

    it.each([
        { field: "departure_at", value: 123 },
        { field: "departure_at", value: "hola" },
        { field: "departure_at", value: "2027-01-12" },
        { field: "departure_at", value: "2027-01-12T07:00:00" },
        { field: "departure_at", value: "2027-02-30T07:00:00Z" },

        { field: "arrival_at", value: 123 },
        { field: "arrival_at", value: "hola" },
        { field: "arrival_at", value: "2027-01-12" },
        { field: "arrival_at", value: "2027-01-12T12:30:00" },
        { field: "arrival_at", value: "2027-02-30T12:30:00Z" }
    ])(
        "debe devolver 400 si $field tiene el valor $value",
        async ({ field, value }) => {

            // Sustituir la fecha válida por una incorrecta
            const invalidTripBody = {
                ...validTripBody,
                [field]: value
            };

            // Realizar la petición
            const response = await request(app)
                .post("/test/trips")
                .send(invalidTripBody);

            // Comprobar el código y formato del error
            expect(response.status).toBe(400);
            expect(response.body).toEqual({
                error: expect.any(String)
            });

            // Comprobar que no se ha ejecutado el controlador
            expect(testController).not.toHaveBeenCalled();
        }
    );


    it("debe admitir fechas con desplazamiento horario", async () => {

        // Preparar fechas con una diferencia horaria respecto a UTC
        const tripBody: CreateTripBody = {
            ...validTripBody,
            departure_at: "2027-01-12T08:00:00+01:00",
            arrival_at: "2027-01-12T13:30:00+01:00"
        };

        // Realizar la petición
        const response = await request(app)
            .post("/test/trips")
            .send(tripBody);

        // Comprobar que las fechas son admitidas
        expect(response.status).toBe(200);

        // Comprobar que se mantienen como cadenas de texto
        expect(response.body).toEqual(tripBody);

        // Comprobar que el controlador se ha ejecutado
        expect(testController).toHaveBeenCalledTimes(1);
    });


    // ---------------------- GESTIÓN DE VARIOS ERRORES -------------------- //

    it("debe devolver los mensajes de varios campos incorrectos", async () => {
    
        // Preparar datos con dos campos incorrectos
        const invalidTripBody = {
            ...validTripBody,
            origin_id: "1057",
            pickup_point: "   "
        };
    
        // Realizar la petición
        const response = await request(app)
            .post("/test/trips")
            .send(invalidTripBody);
    
        // Comprobar el código HTTP
        expect(response.status).toBe(400);
    
        // Comprobar que se devuelven ambos mensajes de validación
        expect(response.body).toEqual({
            error: "El identificador del municipio de origen debe ser un número; El punto de recogida es obligatorio"
        });
    
        // Comprobar que no se ha ejecutado el controlador
        expect(testController).not.toHaveBeenCalled();
    });






});