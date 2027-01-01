import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Transaction } from "sequelize";

import { createTrip } from "../../../src/repositories/trip.repository.ts";
import type { CreateTripData } from "../../../src/types/trip.types.ts";


// ---------------------- MOCKS -------------------- //

const { createMock } = vi.hoisted(() => ({
    createMock: vi.fn()
}));

vi.mock("../../../src/models/models.ts", () => ({
    Trip: { create: createMock },
    Location: {}
}));


// ---------------------- DATOS DE PRUEBA -------------------- //

const data: CreateTripData = {
    carrier_id: 2,
    origin_id: 1057,
    destination_id: 4455,
    pickup_point: "Almacén de Bilbao",
    delivery_point: "Almacén de Madrid",
    departure_at: new Date("2027-01-20T07:00:00.000Z"),
    arrival_at: new Date("2027-01-20T12:30:00.000Z"),
    capacity_l: 2500,
    capacity_g: 1200000,
    price_per_m3_cents: 3500,
    min_price_cents: 1500
};

const trip = {
    ...data,
    id: 21,
    status: "published",
    cancel_description: null
};

const transaction = {} as Transaction;


// ---------------------- PUBLICACIÓN DE VIAJES -------------------- //

describe("Repositorio de viajes - Publicación de viajes", () => {

    beforeEach(() => {
        vi.resetAllMocks();
        createMock.mockResolvedValue(trip);
    });

    it("debe crear un viaje con los datos preparados por el servicio", async () => {

        const response = await createTrip(data);

        expect(createMock).toHaveBeenCalledTimes(1);
        expect(createMock).toHaveBeenCalledWith(
            data,
            { transaction: undefined }
        );

        expect(response).toBe(trip);
    });

    it("debe crear el viaje utilizando la transacción recibida", async () => {

        const response = await createTrip(data, transaction);

        expect(createMock).toHaveBeenCalledTimes(1);
        expect(createMock).toHaveBeenCalledWith(
            data,
            { transaction }
        );

        expect(response).toBe(trip);
    });

    it("debe propagar los errores producidos al crear el viaje", async () => {

        const error = new Error("Error al crear el viaje");

        createMock.mockRejectedValue(error);

        await expect(createTrip(data, transaction)).rejects.toBe(error);
    });

});
