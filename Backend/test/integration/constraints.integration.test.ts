import {
    describe,
    it,
    expect,
    beforeEach,
    afterEach,
    afterAll
} from "vitest";

import { randomUUID } from "node:crypto";
import type { Transaction } from "sequelize";

import connection from "../../src/config/db.ts";
import { Location, User, Booking } from "../../src/models/models.ts";


// Datos ficticios de un municipio para las pruebas
const validLocation = {
    ine_code: "99001",
    name: "Municipio de prueba",
    province: "Provincia de prueba",
    latitude: 43.263,
    longitude: -2.935
};


// ---------------------- TESTS DE RESTRICCIONES DE POSTGRESQL ---------------------- //

describe("Restricciones de la base de datos", () => {

    let transaction: Transaction;


    // Abrir una transacción independiente antes de cada test
    beforeEach(async () => {
        transaction = await connection.transaction();
    });


    // Deshacer las operaciones después de cada test
    afterEach(async () => {
        if (transaction) {
            await transaction.rollback();
        }
    });


    // Cerrar la conexión al finalizar todos los tests
    afterAll(async () => {
        await connection.close();
    });


    // ---------------------- LOCATION ---------------------- //

    // Comprobar la restricción UNIQUE del código INE
    it("debe rechazar un código INE duplicado", async () => {

        const location = await Location.findOne({ transaction });

        if (!location) {
            throw new Error("No hay municipios en el catálogo");
        }

        await expect(Location.create({
            ...validLocation,
            ine_code: location.ine_code
        }, { transaction })).rejects.toMatchObject({
            original: {
                code: "23505",
                constraint: "uq_locations_ine_code"
            }
        });
    });


    // Comprobar que el código INE debe contener cinco dígitos
    it("debe rechazar un código INE con formato inválido", async () => {

        await expect(Location.create({
            ...validLocation,
            ine_code: "ABCDE"
        }, { transaction })).rejects.toMatchObject({
            original: {
                code: "23514",
                constraint: "ck_locations_ine_code"
            }
        });
    });


    // Comprobar los límites de las coordenadas geográficas
    it.each([
        {
            field: "latitude",
            value: 91,
            constraint: "ck_locations_latitude"
        },
        {
            field: "latitude",
            value: -91,
            constraint: "ck_locations_latitude"
        },
        {
            field: "longitude",
            value: 181,
            constraint: "ck_locations_longitude"
        },
        {
            field: "longitude",
            value: -181,
            constraint: "ck_locations_longitude"
        }
    ])("debe rechazar $field con valor $value", async ({
        field,
        value,
        constraint
    }) => {

        await expect(Location.create({
            ...validLocation,
            [field]: value
        }, { transaction })).rejects.toMatchObject({
            original: {
                code: "23514",
                constraint
            }
        });
    });


    // ---------------------- USER ---------------------- //

    // Comprobar la restricción UNIQUE del email
    it("debe rechazar un email duplicado", async () => {

        const userData = {
            name: "Usuario de prueba",
            company_name: "Empresa de prueba",
            email: `${randomUUID()}@example.com`,
            password_hash: "hash-de-prueba",
            role: "client" as const,
            verification_status: null,
            verified_by: null
        };

        // Crear el primer usuario
        await User.create(userData, { transaction });

        // Intentar crear otro usuario con el mismo email
        await expect(User.create(
            userData,
            { transaction }
        )).rejects.toMatchObject({
            original: {
                code: "23505",
                constraint: "uq_users_email"
            }
        });
    });


    // ---------------------- BOOKING ---------------------- //

    // Comprobar que una reserva debe referenciar un viaje existente
    it("debe rechazar una reserva asociada a un viaje inexistente", async () => {

        // Crear un cliente válido
        const client = await User.create({
            name: "Cliente de prueba",
            company_name: "Empresa de prueba",
            email: `${randomUUID()}@example.com`,
            password_hash: "hash-de-prueba",
            role: "client",
            verification_status: null,
            verified_by: null
        }, { transaction });

        // Intentar crear una reserva con un ID de viaje inexistente
        await expect(Booking.create({
            trip_id: -1,
            client_id: client.id,
            cargo_description: "Mercancía de prueba",
            volume_l: 500,
            weight_g: 180000,
            total_price_cents: 1750
        }, { transaction })).rejects.toMatchObject({
            original: {
                code: "23503",
                constraint: "fk_bookings_trip"
            }
        });
    });

});