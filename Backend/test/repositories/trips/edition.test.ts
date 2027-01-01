import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Transaction } from "sequelize";
import type { Trip } from "../../../src/models/models.ts";

import { findTripByIdForUpdate, updateTrip } from "../../../src/repositories/trip.repository.ts";
import type { UpdateTripData } from "../../../src/types/trip.types.ts";

// ---------------------- MOCKS -------------------- //

const { findByPkMock, updateMock } = vi.hoisted(() => ({
    findByPkMock: vi.fn(),
    updateMock: vi.fn()
}));

vi.mock("../../../src/models/models.ts", () => ({
    Trip: { findByPk: findByPkMock },
    Location: {}
}));

const carrierId = 2;

describe("Repositorio de viajes - Edición de viajes", () => {

    // Identificador del viaje que queremos editar
    const tripId = 21;

    // Simular una transacción de Sequelize
    const transaction = {
        LOCK: {
            UPDATE: "UPDATE"
        }
    } as unknown as Transaction;


    // Simular una instancia del modelo Trip
    const trip = {
        id: tripId,
        carrier_id: carrierId,
        status: "published",
        capacity_l: 2500,
        capacity_g: 1200000,
        update: updateMock
    } as unknown as Trip;


    beforeEach(() => {

        // Reiniciar los mocks antes de cada test
        vi.resetAllMocks();

        // Simular que el viaje existe
        findByPkMock.mockResolvedValue(trip);

        // Simular una actualización correcta
        updateMock.mockResolvedValue(trip);
    });


    // ---------------------- CONSULTA Y BLOQUEO DEL VIAJE -------------------- //

    it("debe consultar el viaje por su identificador utilizando un bloqueo de fila", async () => {

        // Buscar el viaje dentro de una transacción
        await findTripByIdForUpdate(tripId, transaction);

        // Comprobar que se realiza una única consulta
        expect(findByPkMock).toHaveBeenCalledTimes(1);

        // Comprobar que se utiliza la transacción y el bloqueo de actualización
        expect(findByPkMock).toHaveBeenCalledWith(
            tripId,
            {
                transaction,
                lock: transaction.LOCK.UPDATE
            }
        );
    });


    it("debe devolver el viaje encontrado", async () => {

        // Recuperar el viaje
        const response = await findTripByIdForUpdate(
            tripId,
            transaction
        );

        // Comprobar que devuelve la instancia recuperada
        expect(response).toBe(trip);
    });


    it("debe devolver null cuando el viaje no existe", async () => {

        // Simular que no existe el viaje solicitado
        findByPkMock.mockResolvedValue(null);

        // Buscar el viaje
        const response = await findTripByIdForUpdate(
            tripId,
            transaction
        );

        // Comprobar que no se ha encontrado ningún viaje
        expect(response).toBeNull();
    });


    // ---------------------- ACTUALIZACIÓN DEL VIAJE -------------------- //

    it("debe actualizar el viaje utilizando la transacción recibida", async () => {

        // Preparar los datos que queremos modificar
        const data: UpdateTripData = {
            capacity_l: 3500,
            capacity_g: 1500000
        };

        // Actualizar el viaje
        await updateTrip(trip, data, transaction);

        // Comprobar que se realiza una única actualización
        expect(updateMock).toHaveBeenCalledTimes(1);

        // Comprobar los datos y la transacción utilizados
        expect(updateMock).toHaveBeenCalledWith(
            data,
            { transaction }
        );
    });


    it("debe permitir una actualización parcial del viaje", async () => {

        // Preparar únicamente el campo que queremos actualizar
        const data: UpdateTripData = {
            pickup_point: "Nuevo punto de recogida"
        };

        await updateTrip(trip, data, transaction);

        // Comprobar que solo se envía el campo proporcionado
        expect(updateMock).toHaveBeenCalledWith(
            {
                pickup_point: "Nuevo punto de recogida"
            },
            { transaction }
        );
    });


    it("debe devolver el viaje actualizado", async () => {

        // Simular el resultado devuelto por Sequelize
        const updatedTrip = {
            ...trip,
            capacity_l: 3500
        };

        updateMock.mockResolvedValue(updatedTrip);

        // Actualizar el viaje
        const response = await updateTrip(
            trip,
            { capacity_l: 3500 },
            transaction
        );

        // Comprobar que devuelve el resultado de la actualización
        expect(response).toBe(updatedTrip);
    });


    // ---------------------- GESTIÓN DE ERRORES -------------------- //

    it("debe propagar los errores producidos al consultar el viaje", async () => {

        // Simular un error inesperado de la base de datos
        const error = new Error("Error al consultar el viaje");

        findByPkMock.mockRejectedValue(error);

        // Comprobar que el repositorio no oculta el error
        await expect(
            findTripByIdForUpdate(tripId, transaction)
        ).rejects.toBe(error);
    });


    it("debe propagar los errores producidos al actualizar el viaje", async () => {

        // Simular un error durante la actualización
        const error = new Error("Error al actualizar el viaje");

        updateMock.mockRejectedValue(error);

        // Comprobar que el repositorio no oculta el error
        await expect(
            updateTrip(
                trip,
                { capacity_l: 3500 },
                transaction
            )
        ).rejects.toBe(error);
    });

});
