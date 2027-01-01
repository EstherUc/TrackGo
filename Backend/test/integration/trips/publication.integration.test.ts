import { describe, it, expect, beforeAll, afterAll } from "vitest";
import express from "express";
import type { Express } from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import jwt from "jsonwebtoken";

import connection from "../../../src/config/db.ts";
import { env } from "../../../src/config/env.ts";
import { Trip } from "../../../src/models/models.ts";

import tripRouter from "../../../src/routes/trip.routes.ts";
import { errorHandler } from "../../../src/middlewares/error.middleware.ts";

import { createTrip } from "../../../src/repositories/trip.repository.ts";
import type { CreateTripData } from "../../../src/types/trip.types.ts";
import { publishTrip } from "../../../src/services/trip.service.ts";

import {
    withRolledBackPublicationFixture,
    withPublicationFixture
} from "./fixtures.ts";


// ---------------------- APLICACIÓN DE PRUEBA -------------------- //

// Utilizar la ruta y sus middlewares reales, sin simular el repositorio de Auth.
const app: Express = express();

app.use(express.json());
app.use(cookieParser());
app.use("/trips", tripRouter);
app.use(errorHandler);

function createTestToken(userId: number): string {

    return jwt.sign(
        { _id: userId.toString() },
        env.JWT_SECRET,
        { expiresIn: "1h" }
    );
}


// ---------------------- TESTS DE INTEGRACIÓN -------------------- //

describe("Integración de publicación de viajes con PostgreSQL", () => {

    beforeAll(async () => {
        await connection.authenticate();
    });

    afterAll(async () => {
        await connection.close();
    });


    // ---------------------- INTEGRACIÓN DEL REPOSITORIO -------------------- //

    it("debe insertar un viaje mediante el repositorio", async () => {

        await withRolledBackPublicationFixture(async ({ carrier, body }, transaction) => {

            const tripData: CreateTripData = {
                ...body,
                carrier_id: carrier.id,
                departure_at: new Date(body.departure_at),
                arrival_at: new Date(body.arrival_at)
            };

            const trip = await createTrip(tripData, transaction);

            expect(trip.id).toBeGreaterThan(0);

            const storedTrip = await Trip.findByPk(trip.id, { transaction });

            expect(storedTrip).not.toBeNull();

            expect(storedTrip?.get({ plain: true })).toMatchObject({
                ...tripData,
                status: "published",
                cancel_description: null
            });
        });
    });


    // ---------------------- INTEGRACIÓN DEL SERVICIO -------------------- //

    it("debe publicar un viaje válido mediante el servicio", async () => {

        await withRolledBackPublicationFixture(async ({ carrier, body }, transaction) => {

            const trip = await publishTrip(body, carrier.id, transaction);

            const storedTrip = await Trip.findByPk(trip.id, { transaction });

            expect(storedTrip).not.toBeNull();

            expect(storedTrip?.get({ plain: true })).toMatchObject({
                ...body,
                carrier_id: carrier.id,
                departure_at: new Date(body.departure_at),
                arrival_at: new Date(body.arrival_at),
                status: "published",
                cancel_description: null
            });
        });
    });


    it("debe ignorar los atributos no permitidos enviados en el body", async () => {

        await withRolledBackPublicationFixture(async ({ carrier, body }, transaction) => {

            const modifiedBody = {
                ...body,
                carrier_id: carrier.verified_by,
                status: "completed",
                cancel_description: "Motivo no permitido"
            };

            const trip = await publishTrip(modifiedBody, carrier.id, transaction);

            const storedTrip = await Trip.findByPk(trip.id, { transaction });

            expect(storedTrip?.carrier_id).toBe(carrier.id);
            expect(storedTrip?.status).toBe("published");
            expect(storedTrip?.cancel_description).toBeNull();
        });
    });


    // ---------------------- INTEGRACIÓN DE LA RUTA Y AUTENTICACIÓN -------------------- //

    // La recuperación del transportista se realiza ahora desde isAuthenticated.
    it("debe recuperar al transportista verificado de PostgreSQL y publicar mediante la ruta", async () => {

        await withPublicationFixture(async ({ carrier, body }) => {

            const response = await request(app)
                .post("/trips")
                .set("Cookie", `token=${createTestToken(carrier.id)}`)
                .send(body);

            expect(response.status).toBe(201);

            expect(response.body.data).toMatchObject({
                carrier_id: carrier.id,
                status: "published",
                cancel_description: null
            });

            const storedTrip = await Trip.findByPk(response.body.data.id);

            expect(storedTrip).not.toBeNull();

            expect(storedTrip?.get({ plain: true })).toMatchObject({
                ...body,
                carrier_id: carrier.id,
                departure_at: new Date(body.departure_at),
                arrival_at: new Date(body.arrival_at),
                status: "published"
            });

            expect(await Trip.count({
                where: { carrier_id: carrier.id }
            })).toBe(1);
        });
    });


    // La comprobación de verificación corresponde ahora a requireVerification.
    it.each(["pending", "rejected"] as const)(
        "debe impedir publicar a un transportista con verificación %s",
        async (verificationStatus) => {

            await withPublicationFixture(async ({ carrier, body }) => {

                const response = await request(app)
                    .post("/trips")
                    .set("Authorization", `Bearer ${createTestToken(carrier.id)}`)
                    .send(body);

                expect(response.status).toBe(403);

                expect(response.body).toEqual({
                    error: "Tu cuenta todavía no está verificada"
                });

                expect(await Trip.count({
                    where: { carrier_id: carrier.id }
                })).toBe(0);

            }, verificationStatus);
        }
    );

});
