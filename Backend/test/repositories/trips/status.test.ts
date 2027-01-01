import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Transaction } from "sequelize";
import type { Trip } from "../../../src/models/models.ts";

import { updateTripStatus } from "../../../src/repositories/trip.repository.ts";

// ---------------------- MOCKS -------------------- //

const updateMock = vi.fn();

// Evitar cargar los modelos y conectarse a la base de datos real
vi.mock("../../../src/models/models.ts", () => ({
    Trip: {},
    Location: {}
}));

const carrierId = 2;

describe("Repositorio de viajes - Cambios de estado", () => {

    // Simular una transacción de Sequelize
    const transaction = {} as Transaction;

    // Simular una instancia del modelo Trip
    const trip = {
        id: 21,
        carrier_id: carrierId,
        status: "published",
        update: updateMock
    } as unknown as Trip;


    beforeEach(() => {

        // Reiniciar los mocks antes de cada test
        vi.resetAllMocks();

        // Simular una actualización correcta
        updateMock.mockResolvedValue(trip);
    });


    // ---------------------- ACTUALIZACIÓN DEL ESTADO -------------------- //

    it.each([
        "in_transit",
        "completed"
    ] as const)(
        "debe actualizar el estado del viaje a %s utilizando la transacción recibida",
        async (status) => {

            // Actualizar el estado del viaje
            await updateTripStatus(trip, { status }, transaction);

            // Comprobar que se realiza una única actualización
            expect(updateMock).toHaveBeenCalledTimes(1);

            // Comprobar que solo se modifica el estado
            // y que se utiliza la misma transacción
            expect(updateMock).toHaveBeenCalledWith(
                { status },
                { transaction }
            );
        }
    );

    it("debe actualizar el estado y el motivo de cancelación utilizando la misma transacción", async () => {

        const cancelDescription = "Avería en el vehículo";

        // Cancelar el viaje indicando el motivo
        await updateTripStatus(
            trip,
            { status: "cancelled", cancel_description: cancelDescription },
            transaction
        );

        // Comprobar que se realiza una única actualización
        expect(updateMock).toHaveBeenCalledTimes(1);

        // Comprobar que ambos campos se guardan en la misma transacción
        expect(updateMock).toHaveBeenCalledWith(
            {
                status: "cancelled",
                cancel_description: cancelDescription
            },
            { transaction }
        );
    });


    it("debe devolver el viaje con el estado y el motivo de cancelación actualizados", async () => {

        const cancelDescription = "Avería en el vehículo";

        // Simular el resultado devuelto por Sequelize
        const updatedTrip = {
            ...trip,
            status: "cancelled",
            cancel_description: cancelDescription
        };

        updateMock.mockResolvedValue(updatedTrip);

        // Actualizar el estado y el motivo del viaje
        const response = await updateTripStatus(
            trip,
            { status: "cancelled", cancel_description: cancelDescription },
            transaction
        );

        // Comprobar que devuelve la instancia actualizada
        expect(response).toBe(updatedTrip);
    });


    // ---------------------- GESTIÓN DE ERRORES -------------------- //

    it("debe propagar los errores producidos al actualizar el estado y el motivo de cancelación", async () => {
        
        const error = new Error(
            "Error al actualizar el estado del viaje"
        );
    
        updateMock.mockRejectedValue(error);
    
        // Comprobar que el repositorio no oculta el error
        await expect(
            updateTripStatus(
                trip,
                { status: "cancelled", cancel_description: "Avería en el vehículo" },
                transaction
            )
        ).rejects.toBe(error);
    });

});
