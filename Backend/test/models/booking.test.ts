import { describe, it, expect } from "vitest";
import Booking from "../../src/models/booking.model.ts";


// Datos válidos de una reserva para las pruebas
const validBooking = {
    trip_id: 1,
    client_id: 5,
    cargo_description: "Material informático embalado",
    volume_l: 500,
    weight_g: 180000,
    total_price_cents: 1750,
    created_at: new Date(),
    updated_at: new Date()
};


// ---------------------- TESTS DEL MODELO BOOKING ---------------------- //

describe("Modelo Booking", () => {

    // Comprobar que una reserva válida supera las validaciones
    it("debe aceptar una reserva con datos válidos", async () => {
        const booking = Booking.build(validBooking);

        await expect(booking.validate()).resolves.toBeDefined();
    });


    // Comprobar el estado asignado automáticamente
    it("debe asignar pending como estado por defecto", () => {
        const booking = Booking.build(validBooking);

        expect(booking.status).toBe("pending");
    });


    // Comprobar la normalización de la descripción
    it("debe eliminar los espacios de los extremos de la descripción", () => {
        const booking = Booking.build({
            ...validBooking,
            cargo_description: "   Material informático embalado   "
        });

        expect(booking.cargo_description).toBe(
            "Material informático embalado"
        );
    });


    // Comprobar que la descripción no puede estar vacía
    it("debe rechazar una descripción vacía", async () => {
        const booking = Booking.build({
            ...validBooking,
            cargo_description: "   "
        });

        await expect(booking.validate()).rejects.toThrow(
            "La descripción de la mercancía no puede estar vacía"
        );
    });


    // Comprobar las validaciones del volumen, peso y precio
    it.each([
        {
            field: "volume_l",
            value: 0,
            message: "El volumen en litros debe ser mayor que 0"
        },
        {
            field: "volume_l",
            value: -1,
            message: "El volumen en litros debe ser mayor que 0"
        },
        {
            field: "volume_l",
            value: 1.5,
            message: "El volumen en litros debe ser un número entero"
        },
        {
            field: "weight_g",
            value: 0,
            message: "El peso en gramos debe ser mayor que 0"
        },
        {
            field: "weight_g",
            value: -1,
            message: "El peso en gramos debe ser mayor que 0"
        },
        {
            field: "weight_g",
            value: 1.5,
            message: "El peso en gramos debe ser un número entero"
        },
        {
            field: "total_price_cents",
            value: 0,
            message: "El precio total de la reserva debe ser mayor que 0"
        },
        {
            field: "total_price_cents",
            value: -1,
            message: "El precio total de la reserva debe ser mayor que 0"
        },
        {
            field: "total_price_cents",
            value: 1.5,
            message: "El precio total debe expresarse en céntimos enteros"
        }
    ])("debe rechazar $field con valor $value", async ({ field, value, message }) => {

        const booking = Booking.build({
            ...validBooking,
            [field]: value
        });

        await expect(booking.validate()).rejects.toThrow(message);
    });


    // Comprobar que los campos obligatorios rechazan null
    it.each([
        "trip_id",
        "client_id",
        "cargo_description",
        "volume_l",
        "weight_g",
        "total_price_cents"
    ] as const)("debe rechazar el campo obligatorio %s si es null", async (field) => {

        const booking = Booking.build(validBooking);

        // Introducimos intencionadamente un valor inválido
        booking.setDataValue(field, null as never);

        await expect(booking.validate()).rejects.toMatchObject({
            errors: expect.arrayContaining([
                expect.objectContaining({
                    path: field
                })
            ])
        });
    });


        // ---------------------- MOTIVO DE CANCELACIÓN ---------------------- //

    // Comprobar que el motivo de cancelación admite null
    it("debe aceptar un motivo de cancelación nulo", async () => {

        const booking = Booking.build({
            ...validBooking,
            cancel_description: null
        });

        expect(booking.cancel_description).toBeNull();

        await expect(booking.validate()).resolves.toBeDefined();
    });


    // Comprobar que una reserva admite un motivo válido
    it("debe aceptar un motivo de cancelación válido", async () => {

        const booking = Booking.build({
            ...validBooking,
            status: "cancelled",
            cancel_description: "El cliente ya no necesita el transporte"
        });

        expect(booking.cancel_description).toBe(
            "El cliente ya no necesita el transporte"
        );

        await expect(booking.validate()).resolves.toBeDefined();
    });


    // Comprobar la normalización del motivo de cancelación
    it("debe eliminar los espacios de los extremos del motivo de cancelación", () => {

        const booking = Booking.build({
            ...validBooking,
            cancel_description: "   Cambio de planificación   "
        });

        expect(booking.cancel_description).toBe(
            "Cambio de planificación"
        );
    });


    // Comprobar la conversión de motivos vacíos a null
    it.each(["", "   "])(
        "debe convertir el motivo de cancelación vacío %j en null",
        async (description) => {

            const booking = Booking.build({
                ...validBooking,
                cancel_description: description
            });

            expect(booking.cancel_description).toBeNull();

            await expect(booking.validate()).resolves.toBeDefined();
        }
    );


    // Comprobar el validador sin pasar por el setter
    it("debe rechazar un motivo vacío introducido directamente", async () => {

        const booking = Booking.build(validBooking);

        // Introducir un valor vacío evitando la normalización del setter
        booking.setDataValue("cancel_description", "");

        await expect(booking.validate()).rejects.toThrow(
            "El motivo de la cancelación no puede estar vacío"
        );
    });

});