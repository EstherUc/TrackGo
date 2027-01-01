import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { startTrip } from "../../../src/services/trip.service.ts";
import { HttpError } from "../../../src/utils/HttpError.ts";
import { Trip } from "../../../src/models/models.ts";
import { createTestApp, carrierId, tripId, invalidUserIds, createdTrip } from "./helpers.ts";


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


describe("Controlador de inicio de viajes", () => {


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


    it.each(invalidUserIds)(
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
