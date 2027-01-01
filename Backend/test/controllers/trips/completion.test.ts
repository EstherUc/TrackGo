import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { completeTrip } from "../../../src/services/trip.service.ts";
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


describe("Controlador de finalización de viajes", () => {


    const completedTrip = Trip.build({
        ...createdTrip.get({ plain: true }),
        status: "completed"
    });


    beforeEach(() => {

        vi.resetAllMocks();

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
            data: JSON.parse(JSON.stringify(completedTrip))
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


    it.each(invalidUserIds)(
        "debe devolver 401 si el identificador de usuario no es válido: %s",
        async ({ value }) => {

            const app = createTestApp({ id: value });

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
