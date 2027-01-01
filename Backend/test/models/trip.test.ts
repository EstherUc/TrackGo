import { describe, it, expect } from "vitest";
import Trip from "../../src/models/trip.model.ts";


// Datos válidos de un viaje para las pruebas
const validTrip = {
    carrier_id: 2,
    origin_id: 1057,
    destination_id: 4455,
    pickup_point: "Punto de recogida",
    delivery_point: "Punto de entrega",
    departure_at: new Date("2027-01-20T08:00:00+01:00"),
    arrival_at: new Date("2027-01-20T13:00:00+01:00"),
    capacity_l: 2500,
    capacity_g: 1200000,
    price_per_m3_cents: 3500,
    min_price_cents: 1500,
    created_at: new Date(),
    updated_at: new Date()
};


// ---------------------- TESTS DEL MODELO TRIP ---------------------- //

describe("Modelo Trip", () => {

    // Comprobar que un viaje válido supera las validaciones
    it("debe aceptar un viaje con datos válidos", async () => {
        const trip = Trip.build(validTrip);

        await expect(trip.validate()).resolves.toBeDefined();
    });


    // Comprobar el estado asignado automáticamente
    it("debe asignar published como estado por defecto", () => {
        const trip = Trip.build(validTrip);

        expect(trip.status).toBe("published");
    });


    // Comprobar la normalización de los puntos de recogida y entrega
    it("debe eliminar los espacios de los extremos de los puntos", () => {
        const trip = Trip.build({
            ...validTrip,
            pickup_point: "   Punto de recogida   ",
            delivery_point: "   Punto de entrega   "
        });

        expect(trip.pickup_point).toBe("Punto de recogida");
        expect(trip.delivery_point).toBe("Punto de entrega");
    });


    // Comprobar que los puntos de recogida y entrega no pueden estar vacíos
    it.each([
        {
            field: "pickup_point",
            message: "El punto de recogida no puede estar vacío"
        },
        {
            field: "delivery_point",
            message: "El punto de entrega no puede estar vacío"
        }
    ])("debe rechazar $field si está vacío", async ({ field, message }) => {

        const trip = Trip.build({
            ...validTrip,
            [field]: "   "
        });

        await expect(trip.validate()).rejects.toThrow(message);
    });


    // Comprobar que el origen y el destino deben ser diferentes
    it("debe rechazar un viaje con el mismo origen y destino", async () => {
        const trip = Trip.build({
            ...validTrip,
            destination_id: validTrip.origin_id
        });

        await expect(trip.validate()).rejects.toThrow(
            "El origen y el destino deben ser diferentes"
        );
    });


    // Comprobar que la llegada debe ser posterior a la salida
    it.each([
        new Date("2027-01-20T07:00:00+01:00"),
        new Date("2027-01-20T08:00:00+01:00")
    ])("debe rechazar una llegada anterior o igual a la salida: %s", async (arrival) => {

        const trip = Trip.build({
            ...validTrip,
            arrival_at: arrival
        });

        await expect(trip.validate()).rejects.toThrow(
            "La fecha de llegada debe ser posterior a la de salida"
        );
    });


    // Comprobar que las fechas deben ser válidas
    it.each([
        {
            field: "departure_at",
            message: "La fecha de salida no es válida"
        },
        {
            field: "arrival_at",
            message: "La fecha de llegada no es válida"
        }
    ])("debe rechazar $field si contiene una fecha inválida", async ({ field, message }) => {

        const trip = Trip.build({
            ...validTrip,
            [field]: new Date("fecha-invalida")
        });

        await expect(trip.validate()).rejects.toThrow(message);
    });


    // Comprobar las validaciones de capacidades y precios
    it.each([
        {
            field: "capacity_l",
            value: 0,
            message: "La capacidad en litros debe ser mayor que 0"
        },
        {
            field: "capacity_l",
            value: 1.5,
            message: "La capacidad en litros debe ser un número entero"
        },
        {
            field: "capacity_g",
            value: -1,
            message: "La capacidad en gramos debe ser mayor que 0"
        },
        {
            field: "capacity_g",
            value: 1.5,
            message: "La capacidad en gramos debe ser un número entero"
        },
        {
            field: "price_per_m3_cents",
            value: 0,
            message: "El precio por m³ debe ser mayor que 0"
        },
        {
            field: "price_per_m3_cents",
            value: 1.5,
            message: "El precio por m³ debe expresarse en céntimos enteros"
        },
        {
            field: "min_price_cents",
            value: -1,
            message: "El precio mínimo no puede ser negativo"
        },
        {
            field: "min_price_cents",
            value: 1.5,
            message: "El precio mínimo debe expresarse en céntimos enteros"
        }
    ])("debe rechazar $field con valor $value", async ({ field, value, message }) => {

        const trip = Trip.build({
            ...validTrip,
            [field]: value
        });

        await expect(trip.validate()).rejects.toThrow(message);
    });


    // Comprobar que se permite no establecer un precio mínimo
    it("debe permitir un precio mínimo de cero céntimos", async () => {
        const trip = Trip.build({
            ...validTrip,
            min_price_cents: 0
        });

        await expect(trip.validate()).resolves.toBeDefined();
    });


    // ---------------------- MOTIVO DE CANCELACIÓN ---------------------- //

    describe("Motivo de cancelación", () => {

        it("debe asignar null al motivo de cancelación por defecto", () => {
            const trip = Trip.build(validTrip);

            expect(trip.cancel_description).toBeNull();
        });


        it("debe aceptar un motivo de cancelación nulo", async () => {
            const trip = Trip.build({
                ...validTrip,
                cancel_description: null
            });

            expect(trip.cancel_description).toBeNull();

            await expect(trip.validate()).resolves.toBeDefined();
        });


        it("debe aceptar un motivo de cancelación válido", async () => {
            const trip = Trip.build({
                ...validTrip,
                status: "cancelled",
                cancel_description: "Avería en el vehículo"
            });

            expect(trip.cancel_description).toBe("Avería en el vehículo");

            await expect(trip.validate()).resolves.toBeDefined();
        });


        it("debe eliminar los espacios de los extremos del motivo", async () => {
            const trip = Trip.build({
                ...validTrip,
                status: "cancelled",
                cancel_description: "   Avería en el vehículo   "
            });

            expect(trip.cancel_description).toBe("Avería en el vehículo");

            await expect(trip.validate()).resolves.toBeDefined();
        });


        it.each(["", "   "])(
            "debe rechazar un motivo de cancelación vacío: %j",
            async (description) => {
                const trip = Trip.build({
                    ...validTrip,
                    status: "cancelled",
                    cancel_description: description
                });

                expect(trip.cancel_description).toBe("");

                await expect(trip.validate()).rejects.toThrow(
                    "El motivo de la cancelación no puede estar vacío"
                );
            }
        );


        it("debe rechazar un motivo vacío introducido directamente", async () => {
            const trip = Trip.build({
                ...validTrip,
                status: "cancelled"
            });

            // Evitar la normalización del setter para comprobar el validador
            trip.setDataValue("cancel_description", "");

            await expect(trip.validate()).rejects.toThrow(
                "El motivo de la cancelación no puede estar vacío"
            );
        });

    });

});
