import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";

import type { Transaction } from "sequelize";

import connection from "../../src/config/db.ts";

import { User, Location, Trip } from "../../src/models/models.ts";

import {
    createTrip,
    findTripPublisherById
} from "../../src/repositories/trip.repository.ts";

import type {
    CreateTripBody,
    CreateTripData
} from "../../src/types/trip.types.ts";
import { publishTrip } from "../../src/services/trip.service.ts";


// ---------------------- DATOS DE PRUEBA -------------------- //

// Preparar los datos necesarios para publicar un viaje
async function createPublicationFixture(transaction: Transaction) {

    // Obtener los municipios mediante sus códigos INE
    const origin = await Location.findOne({
        where: { ine_code: "48020" },
        transaction
    });

    const destination = await Location.findOne({
        where: { ine_code: "28079" },
        transaction
    });

    // Comprobar que los municipios están disponibles en la base de datos
    if (!origin || !destination) {
        throw new Error("No se encuentran los municipios de prueba");
    }

    // Crear un administrador de prueba
    const admin = await User.create({
        name: "Administrador de prueba",
        email: `test-admin-${randomUUID()}@example.com`,
        password_hash: "hash-de-prueba",
        company_name: null,
        role: "admin",
        verification_status: null,
        verified_by: null
    }, { transaction });

    // Crear un transportista verificado
    const carrier = await User.create({
        name: "Transportista de prueba",
        email: `test-carrier-${randomUUID()}@example.com`,
        password_hash: "hash-de-prueba",
        company_name: "Transportes de prueba",
        role: "carrier",
        verification_status: "verified",
        verified_by: admin.id
    }, { transaction });


    // Obtener la fecha y hora actuales
    const now = Date.now();

    // Preparar los datos válidos para publicar un viaje
    const body: CreateTripBody = {
        origin_id: origin.id,
        destination_id: destination.id,
        pickup_point: "Almacén de prueba de Bilbao",
        delivery_point: "Almacén de prueba de Madrid",
        departure_at: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
        arrival_at: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
        capacity_l: 2500,
        capacity_g: 1200000,
        price_per_m3_cents: 3500,
        min_price_cents: 1500
    };

    // Devolver los datos preparados
    return {
        carrier,
        body
    };

}


// ---------------------- TESTS DE INTEGRACIÓN -------------------- //

describe("Integración de publicación de viajes con PostgreSQL", () => {

    beforeAll(async () => {

        // Comprobar la conexión con PostgreSQL
        await connection.authenticate();
    });

    afterAll(async () => {

        // Cerrar la conexión al finalizar los tests
        await connection.close();
    });


    it("debe recuperar el transportista mediante el repositorio", async () => {

        // Iniciar una transacción
        const transaction = await connection.transaction();

        try {

            // Crear los datos necesarios para la prueba
            const { carrier } = await createPublicationFixture(transaction);

            // Buscar al transportista mediante el repositorio real
            const foundCarrier = await findTripPublisherById(
                carrier.id,
                transaction
            );

            // Comprobar que se ha encontrado al transportista
            expect(foundCarrier).not.toBeNull();

            // Comprobar los datos recuperados
            expect(foundCarrier?.id).toBe(carrier.id);
            expect(foundCarrier?.role).toBe("carrier");
            expect(foundCarrier?.verification_status).toBe("verified");

        } finally {

            // Deshacer los cambios realizados durante la prueba
            await transaction.rollback();
        }
    });


    it("debe insertar un viaje mediante el repositorio", async () => {

        // Iniciar una transacción
        const transaction = await connection.transaction();

        try {

            // Preparar el transportista y los datos del viaje
            const { carrier, body } =
                await createPublicationFixture(transaction);

            // Preparar los datos que necesita el repositorio
            const tripData: CreateTripData = {
                ...body,
                carrier_id: carrier.id,
                departure_at: new Date(body.departure_at),
                arrival_at: new Date(body.arrival_at)
            };

            // Insertar el viaje mediante el repositorio real
            const trip = await createTrip(tripData, transaction);

            // Comprobar que se ha generado un identificador
            expect(trip.id).toBeGreaterThan(0);

            // Consultar el viaje directamente en PostgreSQL
            const storedTrip = await Trip.findByPk(trip.id, {
                transaction
            });

            // Comprobar que el viaje existe en la base de datos
            expect(storedTrip).not.toBeNull();

            // Comprobar los datos almacenados
            expect(storedTrip?.get({ plain: true })).toMatchObject({
                ...tripData,
                status: "published"
            });

        } finally {

            // Deshacer la creación de usuarios y del viaje
            await transaction.rollback();
        }
    });


    // ---------------------- INTEGRACIÓN DEL SERVICIO -------------------- //

    it("debe publicar un viaje válido mediante el servicio", async () => {

        // Iniciar una transacción
        const transaction = await connection.transaction();

        try {

            // Preparar el transportista y los datos del viaje
            const { carrier, body } =
                await createPublicationFixture(transaction);

            // Publicar el viaje mediante el servicio real
            const trip = await publishTrip(
                body,
                carrier.id,
                transaction
            );

            // Consultar el viaje creado en PostgreSQL
            const storedTrip = await Trip.findByPk(trip.id, {
                transaction
            });

            // Comprobar que el viaje existe en la base de datos
            expect(storedTrip).not.toBeNull();

            // Comprobar los datos almacenados
            expect(storedTrip?.get({ plain: true })).toMatchObject({
                ...body,
                carrier_id: carrier.id,
                departure_at: new Date(body.departure_at),
                arrival_at: new Date(body.arrival_at),
                status: "published"
            });

        } finally {

            // Deshacer los cambios realizados durante la prueba
            await transaction.rollback();
        }
    });


    it("debe impedir publicar a un transportista no verificado", async () => {

        // Iniciar una transacción
        const transaction = await connection.transaction();

        try {

            // Preparar los datos de prueba
            const { carrier, body } =
                await createPublicationFixture(transaction);

            // Cambiar el estado de verificación del transportista
            await carrier.update({
                verification_status: "pending",
                verified_by: null
            }, { transaction });

            // Comprobar que el servicio impide publicar el viaje
            await expect(
                publishTrip(body, carrier.id, transaction)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 403
            });

            // Contar los viajes almacenados para este transportista
            const tripCount = await Trip.count({
                where: { carrier_id: carrier.id },
                transaction
            });

            // Comprobar que no se ha creado ningún viaje
            expect(tripCount).toBe(0);

        } finally {

            // Deshacer los cambios realizados durante la prueba
            await transaction.rollback();
        }
    });


    it("debe ignorar los atributos no permitidos enviados en el body", async () => {

        // Iniciar una transacción
        const transaction = await connection.transaction();
        
        try {
        
            // Preparar los datos de prueba
            const { carrier, body } =
                await createPublicationFixture(transaction);
        
            // Simular el envío de atributos que el usuario no puede establecer
            const modifiedBody = {
                ...body,
                carrier_id: carrier.verified_by,
                status: "completed"
            };
        
            // Publicar el viaje con el identificador real del transportista
            const trip = await publishTrip(
                modifiedBody,
                carrier.id,
                transaction
            );
        
            // Consultar el viaje creado
            const storedTrip = await Trip.findByPk(trip.id, {
                transaction
            });
        
            // Comprobar que el viaje pertenece al transportista autenticado
            expect(storedTrip?.carrier_id).toBe(carrier.id);
        
            // Comprobar que conserva el estado inicial de publicación
            expect(storedTrip?.status).toBe("published");
        
        } finally {
        
            // Deshacer los cambios realizados durante la prueba
            await transaction.rollback();
        }
    });



});


