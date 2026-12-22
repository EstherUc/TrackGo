import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

import { publishTripController } from "../../src/controllers/trip.controller.ts";
import { publishTrip } from "../../src/services/trip.service.ts";
import { errorHandler } from "../../src/middlewares/error.middleware.ts";

import type { CreateTripBody } from "../../src/types/trip.types.ts";
import { Trip } from "../../src/models/models.ts";
import { HttpError } from "../../src/utils/HttpError.ts";


// ---------------------- MOCKS -------------------- //

// Simular el servicio para aislar las pruebas del controlador
vi.mock("../../src/services/trip.service.ts", () => ({
    publishTrip: vi.fn()
}));



// ---------------------- APLICACIÓN DE PRUEBA -------------------- //

// Crear una aplicación Express con un usuario autenticado simulado
function createTestApp(user?: { userId?: unknown }) {

    const app = express();

    // Permitir peticiones con cuerpo JSON
    app.use(express.json());

    // Simular el usuario que proporcionaría el middleware de autenticación
    if (user !== undefined) {

        app.use((req, _res, next) => {

            // Añadir la propiedad user a la petición
            Object.assign(req, { user });

            next();
        });
    }

    // Registrar el controlador real en una ruta de prueba
    app.post("/test/trips", publishTripController);

    // Registrar el middleware centralizado de errores
    app.use(errorHandler);

    return app;
}


// ---------------------- DATOS DE PRUEBA -------------------- //

// Identificador del transportista
const carrierId = 2;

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


// Construir el viaje que devolverá el servicio simulado
const createdTrip = Trip.build({
    ...validTripBody,
    id: 100,
    carrier_id: carrierId,
    departure_at: new Date(validTripBody.departure_at),
    arrival_at: new Date(validTripBody.arrival_at),
    status: "published",
    created_at: new Date(),
    updated_at: new Date()
});



// ---------------------- TESTS DEL CONTROLADOR -------------------- //

describe("Controlador de publicación de viajes", () => {

    beforeEach(() => {

        // Reiniciar los mocks antes de cada test
        vi.resetAllMocks();
    });


    it("debe devolver 401 si el usuario no está autenticado", async () => {

        // Crear una aplicación sin usuario autenticado
        const app = createTestApp();

        // Realizar una petición de publicación
        const response = await request(app)
            .post("/test/trips")
            .send(validTripBody);

        // Comprobar el código y mensaje del error
        expect(response.status).toBe(401);
        expect(response.body).toEqual({
            error: "No autorizado"
        });

        // Comprobar que no se ha ejecutado el servicio
        expect(publishTrip).not.toHaveBeenCalled();
    });


    // ---------------------- IDENTIFICACIÓN DEL USUARIO -------------------- //

    it.each([
        { value: undefined },
        { value: null },
        { value: "2" },
        { value: 0 },
        { value: -1 },
        { value: 2.5 }
    ])(
        "debe devolver 401 si el identificador es $value",
        async ({ value }) => {
        
            // Crear una aplicación con un identificador incorrecto
            const app = createTestApp({ userId: value });
        
            // Realizar la petición
            const response = await request(app)
                .post("/test/trips")
                .send(validTripBody);
        
            // Comprobar que el usuario no está autorizado
            expect(response.status).toBe(401);
            expect(response.body).toEqual({
                error: "No autorizado"
            });
        
            // Comprobar que no se ha ejecutado el servicio
            expect(publishTrip).not.toHaveBeenCalled();
        }
    );


    // ---------------------- PUBLICACIÓN CORRECTA -------------------- //

    it("debe devolver 201 cuando el viaje se publica correctamente", async () => {

        // Crear una aplicación con un usuario autenticado
        const app = createTestApp({ userId: carrierId });

        // Simular que el servicio publica correctamente el viaje
        vi.mocked(publishTrip).mockResolvedValue(createdTrip);

        // Realizar la petición
        const response = await request(app)
            .post("/test/trips")
            .send(validTripBody);

        // Comprobar el código HTTP de creación
        expect(response.status).toBe(201);

        // Comprobar que se devuelve el viaje creado en formato JSON
        expect(response.body).toEqual({
            data: JSON.parse(JSON.stringify(createdTrip))
        });

        // Comprobar que el servicio se ejecuta una sola vez
        expect(publishTrip).toHaveBeenCalledTimes(1);

        // Comprobar que el servicio recibe los datos y el usuario autenticado
        expect(publishTrip).toHaveBeenCalledWith(
            validTripBody,
            carrierId
        );
    });



    // ---------------------- SEGURIDAD DEL CONTROLADOR -------------------- //

    it("no debe utilizar un identificador del body como autenticación", async () => {

        // Crear una aplicación sin usuario autenticado
        const app = createTestApp();

        // Enviar identificadores adicionales en el cuerpo de la petición
        const tripBody = {
            ...validTripBody,
            carrier_id: carrierId,
            userId: carrierId
        };

        // Realizar la petición
        const response = await request(app)
            .post("/test/trips")
            .send(tripBody);

        // Comprobar que el usuario sigue sin estar autorizado
        expect(response.status).toBe(401);
        expect(response.body).toEqual({
            error: "No autorizado"
        });

        // Comprobar que no se ha ejecutado el servicio
        expect(publishTrip).not.toHaveBeenCalled();
    });



    // ---------------------- ERRORES DEL SERVICIO -------------------- //

    it("debe gestionar correctamente un error controlado del servicio", async () => {

        // Crear una aplicación con un usuario autenticado
        const app = createTestApp({ userId: carrierId });

        // Simular que el servicio lanza un error personalizado
        vi.mocked(publishTrip).mockRejectedValue(
            new HttpError(403, "El transportista no está verificado")
        );

        // Realizar la petición
        const response = await request(app)
            .post("/test/trips")
            .send(validTripBody);

        // Comprobar que se conserva el código HTTP del error
        expect(response.status).toBe(403);

        // Comprobar que se conserva el mensaje del error
        expect(response.body).toEqual({
            error: "El transportista no está verificado"
        });

        // Comprobar que se ha ejecutado el servicio
        expect(publishTrip).toHaveBeenCalledTimes(1);
    });


    it("debe devolver 500 ante un error inesperado del servicio", async () => {

        // Crear una aplicación con un usuario autenticado
        const app = createTestApp({ userId: carrierId });
        
        // Evitar mostrar en la consola el error provocado por el test
        const consoleSpy = vi.spyOn(console, "error")
            .mockImplementation(() => {});
        
        try {
        
            // Simular un error inesperado del servicio
            vi.mocked(publishTrip).mockRejectedValue(
                new Error("Detalle interno de prueba")
            );
        
            // Realizar la petición
            const response = await request(app)
                .post("/test/trips")
                .send(validTripBody);
        
            // Comprobar el código HTTP de error interno
            expect(response.status).toBe(500);
        
            // Comprobar que no se exponen detalles internos
            expect(response.body).toEqual({
                error: "Error interno del servidor"
            });
        
            // Comprobar que se ha ejecutado el servicio
            expect(publishTrip).toHaveBeenCalledTimes(1);
        
        } finally {
        
            // Restaurar el comportamiento original de console.error
            consoleSpy.mockRestore();
        }
    });





});
