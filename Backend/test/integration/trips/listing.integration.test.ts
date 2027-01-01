import { describe, it, expect, beforeAll, afterAll } from "vitest";

import connection from "../../../src/config/db.ts";
import { Location } from "../../../src/models/models.ts";
import { publishTrip, getMyTrips } from "../../../src/services/trip.service.ts";
import { withPublicationFixture } from "./fixtures.ts";


// ---------------------- TESTS DE INTEGRACIÓN -------------------- //

describe("Integración de consulta de mis viajes con PostgreSQL", () => {

    beforeAll(async () => {
        await connection.authenticate();
    });

    afterAll(async () => {
        await connection.close();
    });


    // ---------------------- PROPIEDAD, ORDENACIÓN Y PAGINACIÓN -------------------- //

    it("debe devolver solamente los viajes propios, ordenados y paginados", async () => {

        await withPublicationFixture(async ({ carrier, body }) => {

            const first = await publishTrip(body, carrier.id);
            const second = await publishTrip(body, carrier.id);

            const later = await publishTrip({
                ...body,
                departure_at: new Date(first.departure_at.getTime() + 48 * 60 * 60 * 1000).toISOString(),
                arrival_at: new Date(first.arrival_at.getTime() + 48 * 60 * 60 * 1000).toISOString()
            }, carrier.id);

            await withPublicationFixture(async (otherFixture) => {

                // Este viaje no debe aparecer en ninguna página del primer transportista.
                await publishTrip(body, otherFixture.carrier.id);

                const firstPage = await getMyTrips(carrier.id, { limit: 2 });

                // Fecha de salida descendente y, en caso de empate, id descendente.
                expect(firstPage.data.map(trip => trip.id)).toEqual([
                    later.id,
                    second.id
                ]);

                expect(firstPage.pagination).toEqual({
                    page: 1,
                    limit: 2,
                    total: 3,
                    total_pages: 2
                });

                const secondPage = await getMyTrips(carrier.id, { page: 2, limit: 2 });

                expect(secondPage.data.map(trip => trip.id)).toEqual([first.id]);

                expect(secondPage.pagination).toEqual({
                    page: 2,
                    limit: 2,
                    total: 3,
                    total_pages: 2
                });
            });
        });
    });


    // ---------------------- FILTROS COMBINADOS -------------------- //

    it("debe combinar estado, municipios e intervalo de fechas inclusivo", async () => {

        await withPublicationFixture(async ({ carrier, body }) => {

            const matching = await publishTrip(body, carrier.id);

            const otherLocation = await Location.findOne({
                where: { ine_code: "08019" }
            });

            if (!otherLocation) {
                throw new Error("No se encuentra el tercer municipio de prueba");
            }

            // Mismas fechas, pero distinto origen o destino.
            await publishTrip({
                ...body,
                origin_id: otherLocation.id
            }, carrier.id);

            await publishTrip({
                ...body,
                destination_id: otherLocation.id
            }, carrier.id);

            // Misma ruta, pero antes y después del intervalo.
            await publishTrip({
                ...body,
                departure_at: new Date(matching.departure_at.getTime() - 12 * 60 * 60 * 1000).toISOString(),
                arrival_at: new Date(matching.arrival_at.getTime() - 12 * 60 * 60 * 1000).toISOString()
            }, carrier.id);

            await publishTrip({
                ...body,
                departure_at: new Date(matching.departure_at.getTime() + 48 * 60 * 60 * 1000).toISOString(),
                arrival_at: new Date(matching.arrival_at.getTime() + 48 * 60 * 60 * 1000).toISOString()
            }, carrier.id);

            // Misma ruta y fechas, pero otro estado.
            const completed = await publishTrip(body, carrier.id);
            await completed.update({ status: "completed" });

            const result = await getMyTrips(carrier.id, {
                status: "published",
                origin_id: body.origin_id,
                destination_id: body.destination_id,
                departure_from: matching.departure_at,
                departure_to: matching.departure_at
            });

            expect(result.data.map(trip => trip.id)).toEqual([matching.id]);
            expect(result.pagination.total).toBe(1);
        });
    });


    it("debe aplicar upcoming true sin excluir viajes pasados cuando es false", async () => {

        await withPublicationFixture(async ({ carrier, body }) => {

            const future = await publishTrip(body, carrier.id);
            const past = await publishTrip(body, carrier.id);
            const completed = await publishTrip(body, carrier.id);

            // Preparar un viaje publicado cuya salida ya ha pasado.
            await past.update({
                departure_at: new Date(Date.now() - 48 * 60 * 60 * 1000),
                arrival_at: new Date(Date.now() - 24 * 60 * 60 * 1000)
            });

            await completed.update({ status: "completed" });

            const upcoming = await getMyTrips(carrier.id, { upcoming: true });

            expect(upcoming.data.map(trip => trip.id)).toEqual([future.id]);

            const allPublished = await getMyTrips(carrier.id, {
                upcoming: false,
                status: "published"
            });

            expect(allPublished.data.map(trip => trip.id)).toEqual([
                future.id,
                past.id
            ]);

            const completedTrips = await getMyTrips(carrier.id, {
                upcoming: false,
                status: "completed"
            });

            expect(completedTrips.data.map(trip => trip.id)).toEqual([completed.id]);
        });
    });


    // ---------------------- ORDENACIÓN POR MUNICIPIOS -------------------- //

    it.each([
        { sort_by: "origin", sort_order: "asc", reverseFirst: false },
        { sort_by: "origin", sort_order: "desc", reverseFirst: true },
        { sort_by: "destination", sort_order: "asc", reverseFirst: true },
        { sort_by: "destination", sort_order: "desc", reverseFirst: false }
    ] as const)(
        "debe ordenar por $sort_by en sentido $sort_order e incluir los municipios",
        async ({ sort_by, sort_order, reverseFirst }) => {

            await withPublicationFixture(async ({ carrier, body }) => {

                // Intercalar la ruta inversa para que ordenar solo por id no sea suficiente.
                const first = await publishTrip(body, carrier.id);

                const reverse = await publishTrip({
                    ...body,
                    origin_id: body.destination_id,
                    destination_id: body.origin_id
                }, carrier.id);

                const second = await publishTrip(body, carrier.id);

                const result = await getMyTrips(carrier.id, { sort_by, sort_order });

                // Bilbao antes de Madrid en ASC y al contrario en DESC.
                // Los viajes del mismo municipio se desempatan por id DESC.
                const expectedIds = reverseFirst
                    ? [reverse.id, second.id, first.id]
                    : [second.id, first.id, reverse.id];

                expect(result.data.map(trip => trip.id)).toEqual(expectedIds);

                const storedTrip = result.data.find(trip => trip.id === second.id);

                expect(storedTrip?.get({ plain: true })).toMatchObject({
                    origin: { id: body.origin_id },
                    destination: { id: body.destination_id }
                });
            });
        }
    );


    // ---------------------- CONSULTA SIN RESULTADOS -------------------- //

    it("debe devolver una lista vacía y paginación a cero si no hay viajes propios", async () => {

        await withPublicationFixture(async ({ carrier }) => {

            const result = await getMyTrips(carrier.id);

            expect(result).toEqual({
                data: [],
                pagination: {
                    page: 1,
                    limit: 20,
                    total: 0,
                    total_pages: 0
                }
            });
        });
    });

});
