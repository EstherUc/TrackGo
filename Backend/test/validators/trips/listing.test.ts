import { describe, it, expect, vi } from "vitest";
import express from "express";
import request from "supertest";
import type { Request, RequestHandler } from "express";
import { validationResult, matchedData } from "express-validator";

import type { MyTripsFilters } from "../../../src/types/trip.types.ts";
import { myTripsValidator } from "../../../src/validators/trip.validator.ts";
import { validateRequest } from "../../../src/middlewares/validation.middleware.ts";
import { errorHandler } from "../../../src/middlewares/error.middleware.ts";

// ---------------------- CONSULTA DE MIS VIAJES -------------------- //

describe("Validaciones de consulta de mis viajes", () => {

    // Ejecutar las validaciones sobre los parámetros de consulta
    async function validateMyTripsQuery(queryParams: Record<string, unknown>){

        // Simular una petición de Express
        const req = {
            query: queryParams
        } as unknown as Request;

        // Ejecutar todas las validaciones
        for(const validator of myTripsValidator){
            await validator.run(req);
        }

        // Recuperar los errores de validación
        return validationResult(req);
    }

    // ---------------------- CONSULTAS VÁLIDAS -------------------- //

    it("debe permitir una consulta sin filtros", async () => {

        const errors = await validateMyTripsQuery({});

        expect(errors.isEmpty()).toBe(true);
    });

    it("debe permitir una consulta con todos los filtros válidos", async () => {

        const errors = await validateMyTripsQuery({
            status: "published",
            origin_id: "1057",
            destination_id: "4455",
            departure_from: "2027-01-01T10:00:00Z",
            departure_to: "2027-01-31T20:00:00Z",
            upcoming: "true",
            page: "2",
            limit: "20",
            sort_by: "departure_at",
            sort_order: "desc"
        });

        expect(errors.isEmpty()).toBe(true);
    });

    // ---------------------- CASOS DE PRUEBA -------------------- //

    const validationCases = [

        // Estado del viaje
        {
            field: "status",
            validValues: ["published", "in_transit", "completed", "cancelled"],
            invalidValues: ["invalid", "", "PUBLISHED"]
        },

        // Municipio de origen
        {
            field: "origin_id",
            validValues: ["1057"],
            invalidValues: ["0", "-1", "1.5", "abc", "", "2147483648"]
        },

        // Municipio de destino
        {
            field: "destination_id",
            validValues: ["4455"],
            invalidValues: ["0", "-1", "1.5", "abc", "", "2147483648"]
        },

        // Fecha inicial
        {
            field: "departure_from",
            validValues: ["2027-01-15T10:00:00Z"],
            invalidValues: [
                "2027-01-15",
                "2027-01-15T10:00:00",
                "2027-02-30T10:00:00Z",
                "fecha-invalida",
                ""
            ]
        },

        // Fecha final
        {
            field: "departure_to",
            validValues: ["2027-01-31T20:00:00Z"],
            invalidValues: [
                "2027-01-15",
                "2027-01-15T10:00:00",
                "2027-02-30T10:00:00Z",
                "fecha-invalida",
                ""
            ]
        },

        // Viajes futuros
        {
            field: "upcoming",
            validValues: ["true", "false"],
            invalidValues: ["1", "0", "yes", "TRUE", ""]
        },

        // Número de página
        {
            field: "page",
            validValues: ["1", "2", "100"],
            invalidValues: ["0", "-1", "1.5", "abc", "", "2147483648"]
        },

        // Número de resultados por página
        {
            field: "limit",
            validValues: ["1", "20", "100"],
            invalidValues: ["0", "-1", "101", "1.5", "abc", ""]
        },

        // Campo de ordenación
        {
            field: "sort_by",
            validValues: ["departure_at", "origin", "destination"],
            invalidValues: ["id", "price_per_m3_cents", "invalid", ""]
        },

        // Dirección de ordenación
        {
            field: "sort_order",
            validValues: ["asc", "desc"],
            invalidValues: ["ASC", "DESC", "invalid", ""]
        }

    ];

    // ---------------------- VALIDACIÓN DE LOS PARÁMETROS -------------------- //

    // Crear un grupo de tests para cada parámetro
    describe.each(validationCases)("Validación de $field", ({
        field,
        validValues,
        invalidValues
    }) => {

        // Comprobar los valores permitidos
        it.each(validValues)(
            "debe aceptar el valor %s",
            async (value) => {

                const errors = await validateMyTripsQuery({
                    [field]: value
                });

                expect(errors.isEmpty()).toBe(true);
            }
        );

        // Comprobar los valores no permitidos
        it.each(invalidValues)(
            "debe rechazar el valor %s",
            async (value) => {

                const errors = await validateMyTripsQuery({
                    [field]: value
                });

                expect(errors.isEmpty()).toBe(false);

                // Comprobar que el error corresponde al campo evaluado
                expect(errors.array()).toEqual(
                    expect.arrayContaining([
                        expect.objectContaining({
                            path: field
                        })
                    ])
                );
            }
        );

        // Comprobar que no se admiten parámetros repetidos
        it("debe rechazar múltiples valores para el mismo parámetro", async () => {

            // Utilizar valores válidos, pero enviados como un array
            const validValue = validValues[0];

            const errors = await validateMyTripsQuery({
                [field]: [validValue, validValue]
            });

            expect(errors.isEmpty()).toBe(false);

            expect(errors.array()).toEqual(
                expect.arrayContaining([
                    expect.objectContaining({
                        path: field
                    })
                ])
            );
        });

    });

});

// ---------------------- SANITIZACIÓN DE CONSULTAS REALES -------------------- //

describe("Datos validados de consulta", () => {

    function createQueryTestApp() {
        const app = express();

        // Capturar los datos antes de serializarlos a JSON, incluidos los objetos Date
        const receiveFilters = vi.fn<(filters: Partial<MyTripsFilters>) => void>();
        const testController: RequestHandler = (req, res) => {
            const filters = matchedData<Partial<MyTripsFilters>>(req, { locations: ["query"] });
            receiveFilters(filters);
            res.status(200).json(filters);
        };

        app.get("/test/trips/my-trips", myTripsValidator, validateRequest, testController);
        app.use(errorHandler);

        return { app, receiveFilters };
    }

    it.each(["true", "false"] as const)(
        "debe entregar números, fechas y el booleano correcto para upcoming=%s",
        async (upcoming) => {
            const { app, receiveFilters } = createQueryTestApp();

            const response = await request(app)
                .get("/test/trips/my-trips")
                .query({
                    status: "published",
                    origin_id: "1057",
                    destination_id: "4455",
                    departure_from: "2027-01-15T10:00:00Z",
                    departure_to: "2027-01-31T21:00:00+01:00",
                    upcoming,
                    page: "2",
                    limit: "100",
                    sort_by: "origin",
                    sort_order: "asc"
                });

            expect(response.status).toBe(200);
            expect(receiveFilters).toHaveBeenCalledTimes(1);
            expect(receiveFilters).toHaveBeenCalledWith({
                status: "published",
                origin_id: 1057,
                destination_id: 4455,
                departure_from: new Date("2027-01-15T10:00:00Z"),
                departure_to: new Date("2027-01-31T20:00:00Z"),
                upcoming: upcoming === "true",
                page: 2,
                limit: 100,
                sort_by: "origin",
                sort_order: "asc"
            });
        }
    );

    it("debe omitir los filtros ausentes y los parámetros no validados", async () => {
        const { app, receiveFilters } = createQueryTestApp();

        const response = await request(app)
            .get("/test/trips/my-trips")
            .query({ carrier_id: "99", unknown_field: "prueba" });

        expect(response.status).toBe(200);
        expect(response.body).toEqual({});
        expect(receiveFilters).toHaveBeenCalledTimes(1);
        expect(receiveFilters).toHaveBeenCalledWith({});
    });

    it("no debe ejecutar el controlador cuando un filtro es inválido", async () => {
        const { app, receiveFilters } = createQueryTestApp();

        const response = await request(app)
            .get("/test/trips/my-trips")
            .query({ upcoming: "yes", page: "2" });

        expect(response.status).toBe(400);
        expect(response.body).toEqual({
            error: "El filtro de viajes futuros debe ser true o false"
        });
        expect(receiveFilters).not.toHaveBeenCalled();
    });

});
