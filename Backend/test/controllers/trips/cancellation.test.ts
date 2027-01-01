import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { cancelTrip } from "../../../src/services/trip.service.ts";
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


describe("Controlador de cancelación de viajes", () => {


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


    it.each(invalidUserIds)("debe devolver 401 ante un identificador de usuario inválido: $value",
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

    it("no debe ejecutar el servicio cuando el motivo está vacío", async () => {

        const app = createTestApp({ id: carrierId });

        const response = await request(app)
            .post(`/test/trips/${tripId}/cancel`)
            .send({ cancel_description: "   " });

        expect(response.status).toBe(400);
        expect(response.body).toEqual({
            error: "Debes introducir un motivo de la cancelación"
        });

        expect(cancelTrip).not.toHaveBeenCalled();
    });

});
