import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { publishTrip } from "../../../src/services/trip.service.ts";
import { HttpError } from "../../../src/utils/HttpError.ts";
import { createTestApp, carrierId, invalidUserIds, validTripBody, createdTrip } from "./helpers.ts";


// ---------------------- MOCKS -------------------- //

// Simular el servicio de viajes para aislar el controlador
vi.mock("../../../src/services/trip.service.ts", () => ({
    publishTrip: vi.fn(),
    getMyTrips: vi.fn(),
    updateTrip: vi.fn(),
    cancelTrip: vi.fn(),
    startTrip: vi.fn(),
    completeTrip: vi.fn()
}));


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

    it.each(invalidUserIds)(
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
            new HttpError(400, "La fecha de salida debe ser futura")
        );

        // Realizar la petición
        const response = await request(app)
            .post("/test/trips")
            .send(validTripBody);

        // Comprobar que se conserva el código HTTP del error
        expect(response.status).toBe(400);

        // Comprobar que se conserva el mensaje del error
        expect(response.body).toEqual({
            error: "La fecha de salida debe ser futura"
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

    // ---------------------- DATOS VALIDADOS -------------------- //

    it("debe enviar al servicio únicamente los campos validados y el usuario autenticado", async () => {

        const app = createTestApp({ id: carrierId });
        vi.mocked(publishTrip).mockResolvedValue(createdTrip);

        const response = await request(app)
            .post("/test/trips")
            .send({
                ...validTripBody,
                id: 999,
                carrier_id: 999,
                userId: 999,
                status: "completed",
                cancel_description: "Motivo no permitido"
            });

        expect(response.status).toBe(201);
        expect(publishTrip).toHaveBeenCalledTimes(1);
        expect(publishTrip).toHaveBeenCalledWith(validTripBody, carrierId);
    });

    it("debe enviar los puntos de recogida y entrega normalizados", async () => {

        const app = createTestApp({ id: carrierId });
        vi.mocked(publishTrip).mockResolvedValue(createdTrip);

        const response = await request(app)
            .post("/test/trips")
            .send({
                ...validTripBody,
                pickup_point: "   Almacén de Bilbao   ",
                delivery_point: "   Almacén de Madrid   "
            });

        expect(response.status).toBe(201);
        expect(publishTrip).toHaveBeenCalledWith(validTripBody, carrierId);
    });

    it("no debe ejecutar el servicio cuando falla la validación del body", async () => {

        const app = createTestApp({ id: carrierId });

        const response = await request(app)
            .post("/test/trips")
            .send({ ...validTripBody, capacity_l: 0 });

        expect(response.status).toBe(400);
        expect(response.body).toEqual({
            error: "La capacidad en litros debe ser un entero positivo válido"
        });

        expect(publishTrip).not.toHaveBeenCalled();
    });

});
