import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { updateTrip } from "../../../src/services/trip.service.ts";
import { HttpError } from "../../../src/utils/HttpError.ts";
import { Trip } from "../../../src/models/models.ts";
import type { UpdateTripConfirmation } from "../../../src/types/trip.types.ts";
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


describe("Controlador de edición de viajes", () => {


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


    it.each(invalidUserIds)(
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
                status: "completed",
                cancel_description: "Motivo no permitido"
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

    it("debe enviar al servicio el punto de recogida normalizado", async () => {

        const app = createTestApp({ id: carrierId });

        const modifiedTrip = Trip.build({
            ...createdTrip.get({ plain: true }),
            pickup_point: "Nuevo almacén"
        });

        vi.mocked(updateTrip).mockResolvedValue({
            data: modifiedTrip,
            warnings: []
        });

        const response = await request(app)
            .patch(`/test/trips/${tripId}`)
            .send({ pickup_point: "   Nuevo almacén   " });

        expect(response.status).toBe(200);
        expect(updateTrip).toHaveBeenCalledTimes(1);
        expect(updateTrip).toHaveBeenCalledWith(
            tripId,
            { pickup_point: "Nuevo almacén" },
            carrierId
        );
    });

});
