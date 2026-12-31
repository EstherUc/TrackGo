import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

import {
    publishTripController,
    getMyTripsController,
    updateTripController,
    cancelTripController,
    startTripController,
    completeTripController
} from "../../src/controllers/trip.controller.ts";

import {
    publishTrip,
    getMyTrips,
    updateTrip,
    cancelTrip,
    startTrip,
    completeTrip
} from "../../src/services/trip.service.ts";

import { myTripsValidator, cancelTripValidator } from "../../src/validators/trip.validator.ts";
import { validateRequest } from "../../src/middlewares/validation.middleware.ts";
import { errorHandler } from "../../src/middlewares/error.middleware.ts";

import type { CreateTripBody, UpdateTripConfirmation } from "../../src/types/trip.types.ts";
import { Trip } from "../../src/models/models.ts";
import { HttpError } from "../../src/utils/HttpError.ts";
import { body } from "express-validator";


// ---------------------- MOCKS -------------------- //

// Simular el servicio para aislar las pruebas del controlador
vi.mock("../../src/services/trip.service.ts", () => ({
    publishTrip: vi.fn(),
    getMyTrips: vi.fn(),
    updateTrip: vi.fn(),
    cancelTrip: vi.fn(),
    startTrip: vi.fn(),
    completeTrip: vi.fn(),
}));



// ---------------------- APLICACIÓN DE PRUEBA -------------------- //

// Crear una aplicación Express con un usuario autenticado simulado
function createTestApp(user?: { id?: unknown }) {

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

    // Registrar el controlador real de consulta de viajes propios
    app.get(
        "/test/trips/my-trips",
        myTripsValidator,
        validateRequest,
        getMyTripsController
    );

    // Registrar el controlador de edición en una ruta de prueba
    app.patch(
        "/test/trips/:id",
        body("capacity_l").optional().isInt({ min: 1 }),
        body("capacity_g").optional().isInt({ min: 1 }),
        body("pickup_point").optional().isString(),
        body("confirm_pending_rejection_ids").optional().isArray({ min: 1 }),
        updateTripController
    );

    // Ruta de prueba para cancelar un viaje
    app.post(
        "/test/trips/:id/cancel",
        cancelTripValidator,
        validateRequest,
        cancelTripController
    );

    // Ruta de prueba para iniciar un viaje
    app.post("/test/trips/:id/start", startTripController);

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


// Preparar la respuesta paginada que devolverá el servicio simulado
const myTripsResult = {
    data: [createdTrip],
    pagination: {
        page: 1,
        limit: 20,
        total: 1,
        total_pages: 1
    }
};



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
            const app = createTestApp({ id: value });
        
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
        const app = createTestApp({ id: carrierId });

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
        const app = createTestApp({ id: carrierId });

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
        const app = createTestApp({ id: carrierId });
        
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



// ---------------------- TESTS DE CONSULTA DE MIS VIAJES -------------------- //

describe("Controlador de consulta de mis viajes", () => {

    beforeEach(() => {

        // Reiniciar los mocks antes de cada test
        vi.resetAllMocks();
    });


    // ---------------------- IDENTIFICACIÓN DEL USUARIO -------------------- //

    it("debe devolver 401 si el usuario no está autenticado", async () => {

        // Crear una aplicación sin usuario autenticado
        const app = createTestApp();

        // Realizar una petición de consulta
        const response = await request(app)
            .get("/test/trips/my-trips");

        // Comprobar el código y mensaje del error
        expect(response.status).toBe(401);
        expect(response.body).toEqual({
            error: "No autorizado"
        });

        // Comprobar que no se ha ejecutado el servicio
        expect(getMyTrips).not.toHaveBeenCalled();
    });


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
            const app = createTestApp({ id: value });

            // Realizar la petición
            const response = await request(app)
                .get("/test/trips/my-trips");

            // Comprobar que el usuario no está autorizado
            expect(response.status).toBe(401);
            expect(response.body).toEqual({
                error: "No autorizado"
            });

            // Comprobar que no se ha ejecutado el servicio
            expect(getMyTrips).not.toHaveBeenCalled();
        }
    );


    // ---------------------- CONSULTA CORRECTA -------------------- //

    it("debe devolver 200 y los viajes paginados cuando no se reciben filtros", async () => {

        // Crear una aplicación con un usuario autenticado
        const app = createTestApp({ id: carrierId });

        // Simular que el servicio devuelve los viajes
        vi.mocked(getMyTrips).mockResolvedValue(myTripsResult);

        // Realizar una petición sin parámetros de consulta
        const response = await request(app)
            .get("/test/trips/my-trips");

        // Comprobar el código HTTP y la respuesta paginada
        expect(response.status).toBe(200);
        expect(response.body).toEqual(
            JSON.parse(JSON.stringify(myTripsResult))
        );

        // Comprobar que el servicio se ejecuta una sola vez
        expect(getMyTrips).toHaveBeenCalledTimes(1);

        // Comprobar que recibe el usuario autenticado y los filtros vacíos
        expect(getMyTrips).toHaveBeenCalledWith(
            carrierId,
            {}
        );
    });


    it("debe devolver 200 cuando el transportista no tiene viajes", async () => {

        // Crear una aplicación con un usuario autenticado
        const app = createTestApp({ id: carrierId });

        // Preparar una respuesta sin viajes
        const emptyResult = {
            data: [],
            pagination: {
                page: 1,
                limit: 20,
                total: 0,
                total_pages: 0
            }
        };

        // Simular que el servicio no encuentra viajes
        vi.mocked(getMyTrips).mockResolvedValue(emptyResult);

        // Realizar la petición
        const response = await request(app)
            .get("/test/trips/my-trips");

        // Comprobar que devuelve una respuesta correcta y vacía
        expect(response.status).toBe(200);
        expect(response.body).toEqual(emptyResult);

        // Comprobar que se ha ejecutado el servicio
        expect(getMyTrips).toHaveBeenCalledTimes(1);
        expect(getMyTrips).toHaveBeenCalledWith(carrierId, {});
    });


    // ---------------------- CONVERSIÓN DE FILTROS -------------------- //

    it("debe convertir los parámetros recibidos a los tipos que necesita el servicio", async () => {

        // Crear una aplicación con un usuario autenticado
        const app = createTestApp({ id: carrierId });

        // Preparar una respuesta correspondiente a la página solicitada
        const paginatedResult = {
            ...myTripsResult,
            pagination: {
                page: 2,
                limit: 10,
                total: 11,
                total_pages: 2
            }
        };

        // Simular la respuesta del servicio
        vi.mocked(getMyTrips).mockResolvedValue(paginatedResult);

        // Realizar una petición con todos los filtros
        const response = await request(app)
            .get("/test/trips/my-trips")
            .query({
                status: "published",
                origin_id: "1057",
                destination_id: "4455",
                departure_from: "2027-01-01T00:00:00+01:00",
                departure_to: "2027-01-31T23:59:59+01:00",
                upcoming: "true",
                page: "2",
                limit: "10",
                sort_by: "destination",
                sort_order: "asc"
            });

        // Comprobar que se devuelve una respuesta correcta
        expect(response.status).toBe(200);
        expect(response.body).toEqual(
            JSON.parse(JSON.stringify(paginatedResult))
        );

        // Comprobar que el servicio se ejecuta una sola vez
        expect(getMyTrips).toHaveBeenCalledTimes(1);

        // Comprobar que el servicio recibe los filtros con los tipos correctos
        expect(getMyTrips).toHaveBeenCalledWith(
            carrierId,
            {
                status: "published",
                origin_id: 1057,
                destination_id: 4455,
                departure_from: new Date("2027-01-01T00:00:00+01:00"),
                departure_to: new Date("2027-01-31T23:59:59+01:00"),
                upcoming: true,
                page: 2,
                limit: 10,
                sort_by: "destination",
                sort_order: "asc"
            }
        );
    });


    it("debe convertir correctamente upcoming false a un booleano", async () => {

        // Crear una aplicación con un usuario autenticado
        const app = createTestApp({ id: carrierId });

        // Simular la respuesta del servicio
        vi.mocked(getMyTrips).mockResolvedValue(myTripsResult);

        // Realizar una petición con el filtro upcoming desactivado
        const response = await request(app)
            .get("/test/trips/my-trips")
            .query({
                upcoming: "false"
            });

        // Comprobar que la petición se realiza correctamente
        expect(response.status).toBe(200);

        // Comprobar que el servicio recibe false y no una cadena de texto
        expect(getMyTrips).toHaveBeenCalledWith(
            carrierId,
            {
                upcoming: false
            }
        );
    });


    // ---------------------- SEGURIDAD DEL CONTROLADOR -------------------- //

    it("no debe utilizar un identificador de la query como autenticación", async () => {

        // Crear una aplicación sin usuario autenticado
        const app = createTestApp();

        // Enviar identificadores mediante los parámetros de consulta
        const response = await request(app)
            .get("/test/trips/my-trips")
            .query({
                carrier_id: carrierId,
                userId: carrierId
            });

        // Comprobar que el usuario sigue sin estar autorizado
        expect(response.status).toBe(401);
        expect(response.body).toEqual({
            error: "No autorizado"
        });

        // Comprobar que no se ha ejecutado el servicio
        expect(getMyTrips).not.toHaveBeenCalled();
    });


    it("debe ignorar los parámetros de consulta no contemplados en el validator", async () => {

        // Crear una aplicación con un usuario autenticado
        const app = createTestApp({ id: carrierId });

        // Simular la respuesta del servicio
        vi.mocked(getMyTrips).mockResolvedValue(myTripsResult);

        // Enviar filtros válidos y parámetros adicionales no permitidos
        const response = await request(app)
            .get("/test/trips/my-trips")
            .query({
                status: "published",
                carrier_id: 99,
                userId: 99,
                unknown_field: "prueba"
            });

        // Comprobar que la petición se realiza correctamente
        expect(response.status).toBe(200);

        // Comprobar que solo se utiliza el identificador del usuario autenticado
        // y los filtros contemplados en el validator
        expect(getMyTrips).toHaveBeenCalledWith(
            carrierId,
            {
                status: "published"
            }
        );
    });


    // ---------------------- VALIDACIÓN DE LA PETICIÓN -------------------- //

    it("no debe ejecutar el servicio cuando existen filtros inválidos", async () => {

        // Crear una aplicación con un usuario autenticado
        const app = createTestApp({ id: carrierId });

        // Realizar una petición con un número de página inválido
        const response = await request(app)
            .get("/test/trips/my-trips")
            .query({
                page: "0"
            });

        // Comprobar el código y mensaje del error
        expect(response.status).toBe(400);
        expect(response.body).toEqual({
            error: "El número de página debe ser un entero positivo válido"
        });

        // Comprobar que no se ha ejecutado el servicio
        expect(getMyTrips).not.toHaveBeenCalled();
    });


    // ---------------------- ERRORES DEL SERVICIO -------------------- //

    it.each([
        {
            status: 401,
            message: "El usuario no existe"
        },
        {
            status: 403,
            message: "Solo los transportistas pueden consultar sus propios viajes"
        },
        {
            status: 400,
            message: "La fecha inicial no puede ser posterior a la fecha final"
        }
    ])(
        "debe gestionar correctamente un error $status del servicio",
        async ({ status, message }) => {

            // Crear una aplicación con un usuario autenticado
            const app = createTestApp({ id: carrierId });

            // Simular que el servicio lanza un error personalizado
            vi.mocked(getMyTrips).mockRejectedValue(
                new HttpError(status, message)
            );

            // Realizar la petición
            const response = await request(app)
                .get("/test/trips/my-trips");

            // Comprobar que se conserva el código HTTP y el mensaje
            expect(response.status).toBe(status);
            expect(response.body).toEqual({
                error: message
            });

            // Comprobar que se ha ejecutado el servicio
            expect(getMyTrips).toHaveBeenCalledTimes(1);
        }
    );


    it("debe devolver 500 ante un error inesperado del servicio", async () => {

        // Crear una aplicación con un usuario autenticado
        const app = createTestApp({ id: carrierId });

        // Evitar mostrar en consola el error provocado por el test
        const consoleSpy = vi.spyOn(console, "error")
            .mockImplementation(() => {});

        try {

            // Simular un error inesperado del servicio
            vi.mocked(getMyTrips).mockRejectedValue(
                new Error("Detalle interno de prueba")
            );

            // Realizar la petición
            const response = await request(app)
                .get("/test/trips/my-trips");

            // Comprobar el código HTTP de error interno
            expect(response.status).toBe(500);

            // Comprobar que no se exponen detalles internos
            expect(response.body).toEqual({
                error: "Error interno del servidor"
            });

            // Comprobar que se ha ejecutado el servicio
            expect(getMyTrips).toHaveBeenCalledTimes(1);

        } finally {

            // Restaurar el comportamiento original de console.error
            consoleSpy.mockRestore();
        }
    });

});


// ---------------------- CONTROLADOR DE EDICIÓN DE VIAJES -------------------- //

describe("Controlador de edición de viajes", () => {

    const tripId = 100;

    // Datos válidos para editar un viaje
    const validUpdateBody = {
        capacity_l: 3000
    };

    // Construir el viaje actualizado que devolverá el servicio
    const updatedTrip = Trip.build({
        ...createdTrip.get({ plain: true }),
        ...validUpdateBody
    });


    beforeEach(() => {

        // Reiniciar los mocks antes de cada test
        vi.resetAllMocks();
    });



    // ---------------------- IDENTIFICACIÓN DEL USUARIO -------------------- //

    it("debe devolver 401 si el usuario no está autenticado", async () => {

        const app = createTestApp();

        const response = await request(app)
            .patch(`/test/trips/${tripId}`)
            .send(validUpdateBody);

        expect(response.status).toBe(401);

        expect(response.body).toEqual({
            error: "No autorizado"
        });

        expect(updateTrip).not.toHaveBeenCalled();
    });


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

            const app = createTestApp({ id: value });

            const response = await request(app)
                .patch(`/test/trips/${tripId}`)
                .send(validUpdateBody);

            expect(response.status).toBe(401);

            expect(response.body).toEqual({
                error: "No autorizado"
            });

            expect(updateTrip).not.toHaveBeenCalled();
        }
    );



    // ---------------------- EDICIÓN CORRECTA -------------------- //

    it("debe devolver 200 cuando el viaje se actualiza correctamente", async () => {

        const app = createTestApp({ id: carrierId });

        // Simular una actualización sin avisos
        vi.mocked(updateTrip).mockResolvedValue({
            data: updatedTrip,
            warnings: []
        });

        const response = await request(app)
            .patch(`/test/trips/${tripId}`)
            .send(validUpdateBody);

        expect(response.status).toBe(200);

        // Comprobar el viaje actualizado y los avisos devueltos
        expect(response.body).toEqual({
            data: JSON.parse(JSON.stringify(updatedTrip)),
            warnings: []
        });

        expect(updateTrip).toHaveBeenCalledTimes(1);

        // Comprobar los argumentos recibidos por el servicio
        expect(updateTrip).toHaveBeenCalledWith(
            tripId,
            validUpdateBody,
            carrierId
        );
    });


    it("debe devolver los avisos generados por el servicio", async () => {

        const app = createTestApp({ id: carrierId });

        const reducedTrip = Trip.build({
            ...createdTrip.get({ plain: true }),
            capacity_l: 2000
        });

        // Simular una actualización con solicitudes pendientes afectadas
        vi.mocked(updateTrip).mockResolvedValue({
            data: reducedTrip,
            warnings: [
                {
                    code: "PENDING_BOOKINGS_WITH_INSUFFICIENT_CAPACITY",
                    message: "Hay solicitudes pendientes que superan la capacidad disponible",
                    booking_ids: [5, 6]
                }
            ]
        });

        const response = await request(app)
            .patch(`/test/trips/${tripId}`)
            .send({ capacity_l: 2000 });

        expect(response.status).toBe(200);

        // Comprobar que el controlador conserva los avisos
        expect(response.body).toEqual({
            data: JSON.parse(JSON.stringify(reducedTrip)),
            warnings: [
                {
                    code: "PENDING_BOOKINGS_WITH_INSUFFICIENT_CAPACITY",
                    message: "Hay solicitudes pendientes que superan la capacidad disponible",
                    booking_ids: [5, 6]
                }
            ]
        });
    });



    // ---------------------- SEGURIDAD DEL CONTROLADOR -------------------- //

    it("no debe utilizar un identificador del body como autenticación", async () => {

        const app = createTestApp();

        const response = await request(app)
            .patch(`/test/trips/${tripId}`)
            .send({
                ...validUpdateBody,
                carrier_id: carrierId,
                userId: carrierId
            });

        expect(response.status).toBe(401);

        expect(updateTrip).not.toHaveBeenCalled();
    });


    it("debe enviar al servicio únicamente los campos validados", async () => {

        const app = createTestApp({ id: carrierId });

        vi.mocked(updateTrip).mockResolvedValue({
            data: updatedTrip,
            warnings: []
        });

        const response = await request(app)
            .patch(`/test/trips/${tripId}`)
            .send({
                ...validUpdateBody,
                id: 999,
                carrier_id: 99,
                userId: 99,
                status: "completed"
            });

        expect(response.status).toBe(200);

        // Comprobar que se ignoran los campos no validados
        expect(updateTrip).toHaveBeenCalledWith(
            tripId,
            validUpdateBody,
            carrierId
        );
    });



    // ---------------------- ERRORES DEL SERVICIO -------------------- //

    it.each([
        {
            status: 403,
            message: "Solo puedes editar tus propios viajes"
        },
        {
            status: 404,
            message: "El viaje no existe"
        },
        {
            status: 409,
            message: "Solo se pueden editar viajes publicados"
        }
    ])(
        "debe devolver $status ante un error controlado del servicio",
        async ({ status, message }) => {

            const app = createTestApp({ id: carrierId });

            // Simular un error controlado del servicio
            vi.mocked(updateTrip).mockRejectedValue(
                new HttpError(status, message)
            );

            const response = await request(app)
                .patch(`/test/trips/${tripId}`)
                .send(validUpdateBody);

            expect(response.status).toBe(status);

            expect(response.body).toEqual({
                error: message
            });

            expect(updateTrip).toHaveBeenCalledTimes(1);
        }
    );


    it("debe devolver 500 ante un error inesperado del servicio", async () => {

        const app = createTestApp({ id: carrierId });

        // Evitar mostrar el error provocado en la consola
        const consoleSpy = vi.spyOn(console, "error")
            .mockImplementation(() => {});

        try {

            vi.mocked(updateTrip).mockRejectedValue(
                new Error("Detalle interno de prueba")
            );

            const response = await request(app)
                .patch(`/test/trips/${tripId}`)
                .send(validUpdateBody);

            expect(response.status).toBe(500);

            // Comprobar que no se exponen detalles internos
            expect(response.body).toEqual({
                error: "Error interno del servidor"
            });

        } finally {

            // Restaurar el comportamiento original de console.error
            consoleSpy.mockRestore();
        }
    });


    // ---------------------- CONFIRMACIÓN DEL RECHAZO DE SOLICITUDES -------------------- //
    
    it("debe devolver 409 cuando la edición requiere confirmar el rechazo de solicitudes", async () => {
    
        const app = createTestApp({ id: carrierId });
    
        const updateBody = {
            pickup_point: "Nuevo almacén"
        };
    
        // Preparar la respuesta que solicita confirmación
        const confirmation: UpdateTripConfirmation = {
            requires_confirmation: true,
            code: "PENDING_BOOKINGS_WILL_BE_REJECTED",
            error: "Si modificas las condiciones del viaje, se rechazarán sus solicitudes pendientes. Debes confirmar la operación",
            booking_ids: [5, 6]
        };
    
        // Simular que el servicio necesita la confirmación del transportista
        vi.mocked(updateTrip).mockResolvedValue(confirmation);
    
        const response = await request(app)
            .patch(`/test/trips/${tripId}`)
            .send(updateBody);
    
        // Comprobar el código HTTP y la información de confirmación
        expect(response.status).toBe(409);
        expect(response.body).toEqual(confirmation);
    
        expect(updateTrip).toHaveBeenCalledTimes(1);
    
        expect(updateTrip).toHaveBeenCalledWith(
            tripId,
            updateBody,
            carrierId
        );
    });
    
    
    it("debe enviar al servicio los identificadores de las solicitudes cuyo rechazo se confirma", async () => {
    
        const app = createTestApp({ id: carrierId });
    
        const updateBody = {
            pickup_point: "Nuevo almacén",
            confirm_pending_rejection_ids: [5, 6]
        };
    
        // Construir el viaje actualizado
        const modifiedTrip = Trip.build({
            ...createdTrip.get({ plain: true }),
            pickup_point: "Nuevo almacén"
        });
    
        // Simular que el servicio completa la edición
        vi.mocked(updateTrip).mockResolvedValue({
            data: modifiedTrip,
            warnings: []
        });
    
        const response = await request(app)
            .patch(`/test/trips/${tripId}`)
            .send(updateBody);
    
        expect(response.status).toBe(200);
    
        expect(response.body).toEqual({
            data: JSON.parse(JSON.stringify(modifiedTrip)),
            warnings: []
        });
    
        // Comprobar que matchedData conserva los identificadores de confirmación
        expect(updateTrip).toHaveBeenCalledWith(
            tripId,
            updateBody,
            carrierId
        );
    });
    
    
    it("debe devolver nuevamente 409 si la confirmación resulta insuficiente", async () => {
    
        const app = createTestApp({ id: carrierId });
    
        const updateBody = {
            pickup_point: "Nuevo almacén",
            confirm_pending_rejection_ids: [5, 6]
        };
    
        // Simular que existe una nueva solicitud pendiente
        const confirmation: UpdateTripConfirmation = {
            requires_confirmation: true,
            code: "PENDING_BOOKINGS_WILL_BE_REJECTED",
            error: "Si modificas las condiciones del viaje, se rechazarán sus solicitudes pendientes. Debes confirmar la operación",
            booking_ids: [5, 6, 7]
        };
    
        vi.mocked(updateTrip).mockResolvedValue(confirmation);
    
        const response = await request(app)
            .patch(`/test/trips/${tripId}`)
            .send(updateBody);
    
        // Comprobar que se vuelve a solicitar confirmación
        expect(response.status).toBe(409);
        expect(response.body).toEqual(confirmation);
    
        expect(updateTrip).toHaveBeenCalledWith(
            tripId,
            updateBody,
            carrierId
        );
    });

});


// ---------------------- CANCELACIÓN DE VIAJES -------------------- //

describe("Controlador de cancelación de viajes", () => {

    const tripId = 100;

    const cancelDescription = "Avería en el vehículo";

    const validCancelBody = {
        cancel_description: cancelDescription
    };

    // Crear un viaje cancelado para simular la respuesta del servicio
    const cancelledTrip = Trip.build({
        ...createdTrip.get({ plain: true }),
        id: tripId,
        status: "cancelled",
        cancel_description: cancelDescription
    });

    beforeEach(() => {
        vi.resetAllMocks();
    });


    // ---------------------- CANCELACIÓN CORRECTA -------------------- //

    it("debe cancelar correctamente un viaje", async () => {

        const app = createTestApp({ id: carrierId });

        // Simular la cancelación del viaje mediante el servicio
        vi.mocked(cancelTrip).mockResolvedValue(cancelledTrip);

        const response = await request(app)
            .post(`/test/trips/${tripId}/cancel`)
            .send(validCancelBody);

        // Comprobar el código HTTP y el contenido de la respuesta
        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            data: JSON.parse(JSON.stringify(cancelledTrip))
        });

        // Comprobar que se han delegado los identificadores correctos
        expect(cancelTrip).toHaveBeenCalledTimes(1);
        expect(cancelTrip).toHaveBeenCalledWith(
            tripId,
            carrierId,
            cancelDescription
        );
    });

    it("debe trasladar al servicio el motivo de cancelación validado y normalizado", async () => {

        const app = createTestApp({ id: carrierId });

        // Simular la cancelación correcta del viaje
        vi.mocked(cancelTrip).mockResolvedValue(cancelledTrip);

        const response = await request(app)
            .post(`/test/trips/${tripId}/cancel`)
            .send({
                cancel_description: "   Avería en el vehículo   "
            });

        expect(response.status).toBe(200);

        // Comprobar que se delega el motivo normalizado al servicio
        expect(cancelTrip).toHaveBeenCalledTimes(1);

        expect(cancelTrip).toHaveBeenCalledWith(
            tripId,
            carrierId,
            cancelDescription
        );

        // Comprobar que la respuesta incluye el motivo
        expect(response.body.data.cancel_description)
            .toBe(cancelDescription);
    });


    // ---------------------- AUTENTICACIÓN -------------------- //

    it("debe devolver 401 si el usuario no está autenticado", async () => {

        const app = createTestApp();

        const response = await request(app)
            .post(`/test/trips/${tripId}/cancel`)
            .send(validCancelBody);

        expect(response.status).toBe(401);

        expect(response.body).toEqual({
            error: "No autorizado"
        });

        // Comprobar que no se ha ejecutado el servicio
        expect(cancelTrip).not.toHaveBeenCalled();
    });


    it.each([
        { value: undefined },
        { value: null },
        { value: "2" },
        { value: 0 },
        { value: -1 },
        { value: 2.5 }
    ])("debe devolver 401 ante un identificador de usuario inválido: $value",
        async ({ value }) => {

            const app = createTestApp({ id: value });

            const response = await request(app)
                .post(`/test/trips/${tripId}/cancel`)
                .send(validCancelBody);

            expect(response.status).toBe(401);

            expect(response.body).toEqual({
                error: "No autorizado"
            });

            expect(cancelTrip).not.toHaveBeenCalled();
        }
    );


    it("no debe permitir autenticar al usuario mediante el body", async () => {

        const app = createTestApp();

        const response = await request(app)
            .post(`/test/trips/${tripId}/cancel`)
            .send({
                ...validCancelBody,
                carrier_id: carrierId
            });

        expect(response.status).toBe(401);

        expect(cancelTrip).not.toHaveBeenCalled();
    });


    it("debe utilizar los identificadores de la ruta y del usuario autenticado", async () => {

        const app = createTestApp({ id: carrierId });

        vi.mocked(cancelTrip).mockResolvedValue(cancelledTrip);

        // Enviar datos que no deben utilizarse para cancelar el viaje
        const response = await request(app)
            .post(`/test/trips/${tripId}/cancel`)
            .send({
                ...validCancelBody,
                id: 999,
                carrier_id: 999,
                status: "completed"
            });

        expect(response.status).toBe(200);

        // Comprobar que el controlador ignora los datos del body
        expect(cancelTrip).toHaveBeenCalledTimes(1);

        expect(cancelTrip).toHaveBeenCalledWith(
            tripId,
            carrierId,
            cancelDescription
        );
    });


    // ---------------------- ERRORES DEL SERVICIO -------------------- //

    it.each([
        {
            status: 403,
            message: "Solo puedes gestionar tus propios viajes"
        },
        {
            status: 404,
            message: "El viaje no existe"
        },
        {
            status: 409,
            message: "Solo se pueden cancelar viajes publicados"
        }
    ])("debe gestionar correctamente un error $status del servicio",
        async ({ status, message }) => {

            const app = createTestApp({ id: carrierId });

            // Simular un error generado por las reglas de negocio
            vi.mocked(cancelTrip).mockRejectedValue(
                new HttpError(status, message)
            );

            const response = await request(app)
                .post(`/test/trips/${tripId}/cancel`)
                .send(validCancelBody);

            // Comprobar que se conserva el código y mensaje del error
            expect(response.status).toBe(status);

            expect(response.body).toEqual({
                error: message
            });

            expect(cancelTrip).toHaveBeenCalledTimes(1);
        }
    );


    // ---------------------- ERRORES INESPERADOS -------------------- //

    it("debe devolver 500 ante un error inesperado del servicio", async () => {

        const app = createTestApp({ id: carrierId });

        // Evitar mostrar el error provocado en la consola
        const consoleSpy = vi.spyOn(console, "error")
            .mockImplementation(() => {});

        try {

            vi.mocked(cancelTrip).mockRejectedValue(
                new Error("Detalle interno de prueba")
            );

            const response = await request(app)
                .post(`/test/trips/${tripId}/cancel`)
                .send(validCancelBody);

            expect(response.status).toBe(500);

            // Comprobar que no se expone información interna
            expect(response.body).toEqual({
                error: "Error interno del servidor"
            });

        } finally {

            // Restaurar el comportamiento original de console.error
            consoleSpy.mockRestore();
        }
    });

});


// ---------------------- CONTROLADOR DE INICIO DE VIAJES -------------------- //

describe("Controlador de inicio de viajes", () => {

    const tripId = 100;

    // Crear un viaje iniciado para simular la respuesta del servicio
    const startedTrip = Trip.build({
        ...createdTrip.get({ plain: true }),
        id: tripId,
        status: "in_transit"
    });


    beforeEach(() => {

        vi.resetAllMocks();
    });



    // ---------------------- INICIO CORRECTO -------------------- //

    it("debe iniciar correctamente un viaje", async () => {

        const app = createTestApp({ id: carrierId });

        // Simular el inicio del viaje mediante el servicio
        vi.mocked(startTrip).mockResolvedValue(startedTrip);

        const response = await request(app)
            .post(`/test/trips/${tripId}/start`);

        // Comprobar el código HTTP y el contenido de la respuesta
        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            data: JSON.parse(JSON.stringify(startedTrip))
        });

        // Comprobar que se han delegado los identificadores correctos
        expect(startTrip).toHaveBeenCalledTimes(1);

        expect(startTrip).toHaveBeenCalledWith(
            tripId,
            carrierId
        );
    });



    // ---------------------- AUTENTICACIÓN -------------------- //

    it("debe devolver 401 si el usuario no está autenticado", async () => {

        const app = createTestApp();

        const response = await request(app)
            .post(`/test/trips/${tripId}/start`);

        expect(response.status).toBe(401);

        expect(response.body).toEqual({
            error: "No autorizado"
        });

        expect(startTrip).not.toHaveBeenCalled();
    });


    it.each([
        { value: undefined },
        { value: null },
        { value: "2" },
        { value: 0 },
        { value: -1 },
        { value: 2.5 }
    ])(
        "debe devolver 401 ante un identificador de usuario inválido: $value",
        async ({ value }) => {

            const app = createTestApp({ id: value });

            const response = await request(app)
                .post(`/test/trips/${tripId}/start`);

            expect(response.status).toBe(401);

            expect(response.body).toEqual({
                error: "No autorizado"
            });

            // Comprobar que no se ha ejecutado el servicio
            expect(startTrip).not.toHaveBeenCalled();
        }
    );



    // ---------------------- SEGURIDAD -------------------- //

    it("no debe permitir autenticar al usuario mediante el body", async () => {

        const app = createTestApp();

        const response = await request(app)
            .post(`/test/trips/${tripId}/start`)
            .send({
                id: 999,
                carrier_id: 999,
                status: "completed"
            });

        expect(response.status).toBe(401);

        expect(startTrip).not.toHaveBeenCalled();
    });


    it("debe utilizar los identificadores de la ruta y del usuario autenticado", async () => {

        const app = createTestApp({ id: carrierId });

        vi.mocked(startTrip).mockResolvedValue(startedTrip);

        // Enviar datos que no deben utilizarse para iniciar el viaje
        const response = await request(app)
            .post(`/test/trips/${tripId}/start`)
            .send({
                id: 999,
                carrier_id: 999,
                status: "completed"
            });

        expect(response.status).toBe(200);

        // Comprobar que se ignoran los datos enviados en el body
        expect(startTrip).toHaveBeenCalledTimes(1);

        expect(startTrip).toHaveBeenCalledWith(
            tripId,
            carrierId
        );

        expect(response.body.data.status).toBe("in_transit");
    });



    // ---------------------- ERRORES DEL SERVICIO -------------------- //

    it.each([
        {
            status: 403,
            message: "Solo puedes gestionar tus propios viajes"
        },
        {
            status: 404,
            message: "El viaje no existe"
        },
        {
            status: 409,
            message: "Solo se pueden iniciar viajes publicados"
        }
    ])(
        "debe gestionar correctamente un error $status del servicio",
        async ({ status, message }) => {

            const app = createTestApp({ id: carrierId });

            // Simular un error generado por las reglas de negocio
            vi.mocked(startTrip).mockRejectedValue(
                new HttpError(status, message)
            );

            const response = await request(app)
                .post(`/test/trips/${tripId}/start`);

            // Comprobar que se conserva el código HTTP
            // y el mensaje de error del servicio
            expect(response.status).toBe(status);

            expect(response.body).toEqual({
                error: message
            });

            expect(startTrip).toHaveBeenCalledTimes(1);
        }
    );



    // ---------------------- ERRORES INESPERADOS -------------------- //

    it("debe devolver 500 ante un error inesperado del servicio", async () => {

        const app = createTestApp({ id: carrierId });

        // Evitar mostrar el error provocado en la consola
        const consoleSpy = vi.spyOn(console, "error")
            .mockImplementation(() => {});

        try {

            vi.mocked(startTrip).mockRejectedValue(
                new Error("Detalle interno de prueba")
            );

            const response = await request(app)
                .post(`/test/trips/${tripId}/start`);

            expect(response.status).toBe(500);

            // Comprobar que no se expone información interna
            expect(response.body).toEqual({
                error: "Error interno del servidor"
            });

        } finally {

            // Restaurar el comportamiento original de console.error
            consoleSpy.mockRestore();
        }
    });

});


// ---------------------- FINALIZACIÓN DE VIAJES -------------------- //

describe("Controlador de finalización de viajes", () => {

    const carrierId = 2;
    const tripId = 1;

    const completedTrip = {
        id: tripId,
        carrier_id: carrierId,
        status: "completed"
    } as Trip;


    // Crear una aplicación de prueba aislando el controlador
    function createTestApp(user?: unknown) {

        const app = express();

        app.use(express.json());

        // Simular el usuario incorporado por el middleware de autenticación
        app.use((req, res, next) => {
            Object.assign(req, { user });
            next();
        });

        app.post(
            "/test/trips/:id/complete",
            completeTripController
        );

        app.use(errorHandler);

        return app;
    }


    beforeEach(() => {

        vi.clearAllMocks();

        // Simular la finalización correcta del viaje
        vi.mocked(completeTrip).mockResolvedValue(completedTrip);
    });


    // ---------------------- FINALIZACIÓN CORRECTA -------------------- //

    it("debe devolver 200 y el viaje finalizado correctamente", async () => {

        const app = createTestApp({ id: carrierId });

        const response = await request(app)
            .post(`/test/trips/${tripId}/complete`);

        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            data: completedTrip
        });

        // Comprobar que se llama al servicio con los datos correctos
        expect(completeTrip).toHaveBeenCalledWith(
            tripId,
            carrierId
        );

        expect(completeTrip).toHaveBeenCalledTimes(1);
    });


    // ---------------------- AUTENTICACIÓN -------------------- //

    it("debe devolver 401 si no existe un usuario autenticado", async () => {

        const app = createTestApp();

        const response = await request(app)
            .post(`/test/trips/${tripId}/complete`);

        expect(response.status).toBe(401);

        expect(response.body).toEqual({
            error: "No autorizado"
        });

        expect(completeTrip).not.toHaveBeenCalled();
    });


    it.each([
        undefined,
        null,
        "2",
        0,
        -1,
        2.5
    ])(
        "debe devolver 401 si el identificador de usuario no es válido: %s",
        async (invalidUserId) => {

            const app = createTestApp({ id: invalidUserId });

            const response = await request(app)
                .post(`/test/trips/${tripId}/complete`);

            expect(response.status).toBe(401);

            expect(response.body).toEqual({
                error: "No autorizado"
            });

            expect(completeTrip).not.toHaveBeenCalled();
        }
    );


    // ---------------------- PROTECCIÓN DE DATOS -------------------- //

    it("no debe permitir suplantar al transportista mediante el body", async () => {

        const app = createTestApp();

        const response = await request(app)
            .post(`/test/trips/${tripId}/complete`)
            .send({
                carrier_id: carrierId
            });

        expect(response.status).toBe(401);

        expect(completeTrip).not.toHaveBeenCalled();
    });


    it("debe ignorar los identificadores y estados enviados en el body", async () => {

        const app = createTestApp({ id: carrierId });

        const response = await request(app)
            .post(`/test/trips/${tripId}/complete`)
            .send({
                id: 99,
                carrier_id: 99,
                status: "published"
            });

        expect(response.status).toBe(200);

        // Utilizar únicamente el id de la ruta y del usuario autenticado
        expect(completeTrip).toHaveBeenCalledWith(
            tripId,
            carrierId
        );

        expect(response.body.data.status).toBe("completed");
    });


    // ---------------------- ERRORES DEL SERVICIO -------------------- //

    it.each([
        {
            status: 403,
            message: "Solo puedes gestionar tus propios viajes"
        },
        {
            status: 404,
            message: "El viaje no existe"
        },
        {
            status: 409,
            message: "Solo se pueden finalizar viajes en tránsito"
        }
    ])(
        "debe devolver $status cuando el servicio genera un error",
        async ({ status, message }) => {

            const app = createTestApp({ id: carrierId });

            // Simular un error controlado del servicio
            vi.mocked(completeTrip).mockRejectedValue(
                new HttpError(status, message)
            );

            const response = await request(app)
                .post(`/test/trips/${tripId}/complete`);

            expect(response.status).toBe(status);

            expect(response.body).toEqual({
                error: message
            });

            expect(completeTrip).toHaveBeenCalledTimes(1);
        }
    );


    it("debe devolver 500 ante un error inesperado del servicio", async () => {

        const app = createTestApp({ id: carrierId });

        // Evitar mostrar el error provocado en la consola
        const consoleSpy = vi.spyOn(console, "error")
            .mockImplementation(() => {});

        try {

            vi.mocked(completeTrip).mockRejectedValue(
                new Error("Detalle interno de prueba")
            );

            const response = await request(app)
                .post(`/test/trips/${tripId}/complete`);

            expect(response.status).toBe(500);

            // Comprobar que no se exponen detalles internos
            expect(response.body).toEqual({
                error: "Error interno del servidor"
            });

        } finally {

            // Restaurar el comportamiento original de console.error
            consoleSpy.mockRestore();
        }
    });

});
