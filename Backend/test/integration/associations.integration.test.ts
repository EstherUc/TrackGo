import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import type { Transaction } from "sequelize";

import connection from "../../src/config/db.ts";
import { User, Location, Trip, Booking } from "../../src/models/models.ts";


// ---------------------- TESTS DE INTEGRACIÓN ---------------------- //

describe("Integración de modelos y asociaciones con PostgreSQL", () => {

    let transaction: Transaction;

    let admin: User;
    let carrier: User;
    let client: User;
    let origin: Location;
    let destination: Location;
    let trip: Trip;
    let booking: Booking;


    // Preparar los datos antes de ejecutar los tests
    beforeAll(async () => {

        // Abrir una transacción
        transaction = await connection.transaction();

        // Identificador único para los emails de prueba
        const testId = randomUUID();

        // Crear un administrador
        admin = await User.create({
            name: "Administrador de prueba",
            company_name: null,
            email: `admin-${testId}@example.com`,
            password_hash: "hash-de-prueba",
            role: "admin",
            verification_status: null,
            verified_by: null
        }, { transaction });

        // Crear un transportista verificado
        carrier = await User.create({
            name: "Transportista de prueba",
            company_name: "Transportes Test",
            email: `carrier-${testId}@example.com`,
            password_hash: "hash-de-prueba",
            role: "carrier",
            verification_status: "verified",
            verified_by: admin.id
        }, { transaction });

        // Crear un cliente
        client = await User.create({
            name: "Cliente de prueba",
            company_name: "Empresa Test",
            email: `client-${testId}@example.com`,
            password_hash: "hash-de-prueba",
            role: "client",
            verification_status: null,
            verified_by: null
        }, { transaction });

        // Obtener dos municipios del catálogo existente
        const locations = await Location.findAll({
            limit: 2,
            order: [["id", "ASC"]],
            transaction
        });

        if (!locations[0] || !locations[1]) {
            throw new Error("Se necesitan al menos dos municipios");
        }

        origin = locations[0];
        destination = locations[1];

        // Crear un viaje de prueba
        trip = await Trip.create({
            carrier_id: carrier.id,
            origin_id: origin.id,
            destination_id: destination.id,
            pickup_point: "Punto de recogida de prueba",
            delivery_point: "Punto de entrega de prueba",
            departure_at: new Date(Date.now() + 86400000),
            arrival_at: new Date(Date.now() + 104400000),
            capacity_l: 2500,
            capacity_g: 1200000,
            price_per_m3_cents: 3500,
            min_price_cents: 1500
        }, { transaction });

        // Crear una reserva de prueba
        booking = await Booking.create({
            trip_id: trip.id,
            client_id: client.id,
            cargo_description: "Mercancía de prueba",
            volume_l: 500,
            weight_g: 180000,
            total_price_cents: 1750
        }, { transaction });

    });


    // Deshacer las operaciones y cerrar la conexión al finalizar
    afterAll(async () => {
        try {
            if (transaction) {
                await transaction.rollback();
            }
        } finally {
            await connection.close();
        }
    });


    // ---------------------- USER Y TRIP ---------------------- //

    it("debe obtener un transportista con sus viajes", async () => {
        const result = await User.findByPk(carrier.id, {
            include: [{
                model: Trip,
                as: "trips"
            }],
            transaction
        });

        expect(result?.toJSON()).toMatchObject({
            id: carrier.id,
            trips: expect.arrayContaining([
                expect.objectContaining({
                    id: trip.id
                })
            ])
        });
    });


    it("debe obtener un viaje con su transportista", async () => {
        const result = await Trip.findByPk(trip.id, {
            include: [{
                model: User,
                as: "carrier"
            }],
            transaction
        });

        expect(result?.toJSON()).toMatchObject({
            id: trip.id,
            carrier: {
                id: carrier.id,
                role: "carrier"
            }
        });
    });


    // ---------------------- LOCATION Y TRIP ---------------------- //

    it("debe obtener un viaje con su origen y destino", async () => {
        const result = await Trip.findByPk(trip.id, {
            include: [
                { model: Location, as: "origin" },
                { model: Location, as: "destination" }
            ],
            transaction
        });

        expect(result?.toJSON()).toMatchObject({
            origin: {
                id: origin.id
            },
            destination: {
                id: destination.id
            }
        });
    });


    it("debe obtener un municipio con sus viajes de origen", async () => {
        const result = await Location.findByPk(origin.id, {
            include: [{
                model: Trip,
                as: "originTrips"
            }],
            transaction
        });

        expect(result?.toJSON()).toMatchObject({
            originTrips: expect.arrayContaining([
                expect.objectContaining({
                    id: trip.id
                })
            ])
        });
    });


    it("debe obtener un municipio con sus viajes de destino", async () => {
        const result = await Location.findByPk(destination.id, {
            include: [{
                model: Trip,
                as: "destinationTrips"
            }],
            transaction
        });

        expect(result?.toJSON()).toMatchObject({
            destinationTrips: expect.arrayContaining([
                expect.objectContaining({
                    id: trip.id
                })
            ])
        });
    });


    // ---------------------- TRIP Y BOOKING ---------------------- //

    it("debe obtener un viaje con sus reservas", async () => {
        const result = await Trip.findByPk(trip.id, {
            include: [{
                model: Booking,
                as: "bookings"
            }],
            transaction
        });

        expect(result?.toJSON()).toMatchObject({
            bookings: expect.arrayContaining([
                expect.objectContaining({
                    id: booking.id
                })
            ])
        });
    });


    it("debe obtener una reserva con su viaje", async () => {
        const result = await Booking.findByPk(booking.id, {
            include: [{
                model: Trip,
                as: "trip"
            }],
            transaction
        });

        expect(result?.toJSON()).toMatchObject({
            trip: {
                id: trip.id
            }
        });
    });


    // ---------------------- USER Y BOOKING ---------------------- //

    it("debe obtener un cliente con sus reservas", async () => {
        const result = await User.findByPk(client.id, {
            include: [{
                model: Booking,
                as: "bookings"
            }],
            transaction
        });

        expect(result?.toJSON()).toMatchObject({
            bookings: expect.arrayContaining([
                expect.objectContaining({
                    id: booking.id
                })
            ])
        });
    });


    it("debe obtener una reserva con su cliente", async () => {
        const result = await Booking.findByPk(booking.id, {
            include: [{
                model: User,
                as: "client"
            }],
            transaction
        });

        expect(result?.toJSON()).toMatchObject({
            client: {
                id: client.id,
                role: "client"
            }
        });
    });


    // ---------------------- USER Y USER ---------------------- //

    it("debe obtener un administrador con sus transportistas revisados", async () => {
        const result = await User.findByPk(admin.id, {
            include: [{
                model: User,
                as: "reviewedCarriers"
            }],
            transaction
        });

        expect(result?.toJSON()).toMatchObject({
            reviewedCarriers: expect.arrayContaining([
                expect.objectContaining({
                    id: carrier.id
                })
            ])
        });
    });


    it("debe obtener un transportista con su administrador verificador", async () => {
        const result = await User.findByPk(carrier.id, {
            include: [{
                model: User,
                as: "verifier"
            }],
            transaction
        });

        expect(result?.toJSON()).toMatchObject({
            verifier: {
                id: admin.id,
                role: "admin"
            }
        });
    });


    // ---------------------- PROTECCIÓN DEL HASH ---------------------- //

    it("no debe devolver el hash en las consultas de usuarios", async () => {
        const result = await User.findByPk(client.id, {
            transaction
        });

        expect(result).not.toBeNull();

        expect(result?.toJSON()).not.toHaveProperty("password_hash");
    });

});