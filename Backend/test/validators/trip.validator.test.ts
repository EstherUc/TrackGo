import { describe, it, expect, vi, beforeEach } from "vitest";
import express from "express";
import request from "supertest";

import type { RequestHandler, Request } from "express";
import type { CreateTripBody } from "../../src/types/trip.types.ts";

import { publishTripValidator, myTripsValidator, updateTripValidator, cancelTripValidator } from "../../src/validators/trip.validator.ts";
import { validateRequest } from "../../src/middlewares/validation.middleware.ts";
import { errorHandler } from "../../src/middlewares/error.middleware.ts";
import { validationResult } from "express-validator";
import { matchedData } from "express-validator";


// ---------------------- APLICACIÓN DE PRUEBA -------------------- //

// Crear una aplicación Express independiente del backend real
const app = express();

// Permitir recibir peticiones con cuerpo JSON
app.use(express.json());

// Crear un controlador simulado para comprobar si se ejecuta
const testController = vi.fn<RequestHandler>((req, res) => {

    // Devolver los datos recibidos después de las validaciones
    res.status(200).json(req.body);
});

// Registrar la ruta de prueba con los validadores y middlewares reales
app.post(
    "/test/trips",
    publishTripValidator,
    validateRequest,
    testController
);

// Registrar la ruta de prueba para la edición de viajes
app.patch(
    "/test/trips/:id",
    updateTripValidator,
    validateRequest,
    testController
);

// Registrar el middleware centralizado de errores
app.use(errorHandler);


// ---------------------- DATOS DE PRUEBA -------------------- //

// Datos válidos para publicar un viaje
const validTripBody: CreateTripBody = {
    origin_id: 1057,
    destination_id: 4455,
    pickup_point: "Almacén de Bilbao",
    delivery_point: "Almacén de Madrid",
    departure_at: "2027-01-12T07:00:00.000Z",
    arrival_at: "2027-01-12T12:30:00.000Z",
    capacity_l: 2500,
    capacity_g: 1200000,
    price_per_m3_cents: 3500,
    min_price_cents: 1500
};



// ---------------------- TESTS DE VALIDACIÓN -------------------- //

describe("Validator de publicación de viajes", () => {

    beforeEach(() => {

        // Limpiar las llamadas del controlador antes de cada test
        testController.mockClear();
    });


    it("debe permitir continuar cuando todos los datos son válidos", async () => {

        // Realizar una petición con datos válidos
        const response = await request(app)
            .post("/test/trips")
            .send(validTripBody);

        // Comprobar que la petición se ha realizado correctamente
        expect(response.status).toBe(200);

        // Comprobar que el controlador recibe los datos correctos
        expect(response.body).toEqual(validTripBody);

        // Comprobar que el controlador se ha ejecutado una sola vez
        expect(testController).toHaveBeenCalledTimes(1);
    });



    it("debe eliminar los espacios de los puntos de recogida y entrega", async () => {

        // Preparar los datos con espacios innecesarios
        const tripBody: CreateTripBody = {
            ...validTripBody,
            pickup_point: "   Almacén de Bilbao   ",
            delivery_point: "   Almacén de Madrid   "
        };

        // Enviar los datos al validator
        const response = await request(app)
            .post("/test/trips")
            .send(tripBody);

        // Comprobar que los datos son válidos
        expect(response.status).toBe(200);

        // Comprobar que se han eliminado los espacios
        expect(response.body.pickup_point).toBe("Almacén de Bilbao");
        expect(response.body.delivery_point).toBe("Almacén de Madrid");

        // Comprobar que el controlador se ha ejecutado
        expect(testController).toHaveBeenCalledTimes(1);
    });



    it("debe devolver 400 si falta el municipio de origen", async () => {

        // Copiar los datos válidos permitiendo que falten propiedades
        const incompleteTripBody: Partial<CreateTripBody> = {
            ...validTripBody
        };

        // Eliminar el identificador del municipio de origen
        delete incompleteTripBody.origin_id;

        // Realizar una petición con datos incompletos
        const response = await request(app)
            .post("/test/trips")
            .send(incompleteTripBody);

        // Comprobar que se devuelve un error de validación
        expect(response.status).toBe(400);

        // Comprobar el formato y mensaje del error
        expect(response.body).toEqual({
            error: "El identificador del municipio de origen debe ser un número"
        });

        // Comprobar que no se ha ejecutado el controlador
        expect(testController).not.toHaveBeenCalled();
    });


    // ---------------------- VALIDACIÓN DE CAMPOS NUMÉRICOS -------------------- //

    it.each([
        "origin_id",
        "destination_id",
        "capacity_l",
        "capacity_g",
        "price_per_m3_cents",
        "min_price_cents"
    ] as const)(
        "debe devolver 400 si el campo %s recibe una cadena de texto",
        async (field) => {

            // Sustituir un valor numérico por una cadena
            const invalidTripBody = {
                ...validTripBody,
                [field]: "123"
            };

            // Realizar la petición con los datos incorrectos
            const response = await request(app)
                .post("/test/trips")
                .send(invalidTripBody);

            // Comprobar el código y formato del error
            expect(response.status).toBe(400);
            expect(response.body).toEqual({
                error: expect.any(String)
            });

            // Comprobar que no se ha ejecutado el controlador
            expect(testController).not.toHaveBeenCalled();
        }
    );


    // ---------------------- VALIDACIÓN DE RANGOS -------------------- //

    it.each([
        { field: "origin_id", value: 0 },
        { field: "destination_id", value: -1 },
        { field: "capacity_l", value: 0 },
        { field: "capacity_g", value: 0 },
        { field: "price_per_m3_cents", value: 0 },
        { field: "min_price_cents", value: -1 },
        { field: "capacity_l", value: 2.5 },
        { field: "capacity_g", value: 2_147_483_648 }
    ])(
        "debe devolver 400 si $field tiene el valor $value",
        async ({ field, value }) => {

            // Sustituir el campo por un valor fuera del rango permitido
            const invalidTripBody = {
                ...validTripBody,
                [field]: value
            };

            // Realizar la petición
            const response = await request(app)
                .post("/test/trips")
                .send(invalidTripBody);

            // Comprobar el código y formato del error
            expect(response.status).toBe(400);
            expect(response.body).toEqual({
                error: expect.any(String)
            });

            // Comprobar que no se ha ejecutado el controlador
            expect(testController).not.toHaveBeenCalled();
        }
    );


    // ---------------------- VALIDACIÓN DE TIPOS INCORRECTOS -------------------- //

    it.each([
        { field: "origin_id", value: [1057] },
        { field: "capacity_l", value: null }
    ])(
        "debe devolver 400 si $field recibe un tipo incorrecto",
        async ({ field, value }) => {

            // Preparar los datos con un tipo incorrecto
            const invalidTripBody = {
                ...validTripBody,
                [field]: value
            };

            // Realizar la petición
            const response = await request(app)
                .post("/test/trips")
                .send(invalidTripBody);

            // Comprobar el código y formato del error
            expect(response.status).toBe(400);
            expect(response.body).toEqual({
                error: expect.any(String)
            });

            // Comprobar que no se ha ejecutado el controlador
            expect(testController).not.toHaveBeenCalled();
        }
    );


    it("debe permitir un precio mínimo por reserva igual a cero", async () => {

        // Preparar un viaje sin importe mínimo por reserva
        const tripBody: CreateTripBody = {
            ...validTripBody,
            min_price_cents: 0
        };

        // Realizar la petición
        const response = await request(app)
            .post("/test/trips")
            .send(tripBody);

        // Comprobar que los datos son válidos
        expect(response.status).toBe(200);

        // Comprobar que se conserva el valor cero
        expect(response.body.min_price_cents).toBe(0);

        // Comprobar que se ha ejecutado el controlador
        expect(testController).toHaveBeenCalledTimes(1);
    });


    // ---------------------- VALIDACIÓN DE CAMPOS DE TEXTO -------------------- //

    it.each([
        { field: "pickup_point", value: "" },
        { field: "pickup_point", value: "   " },
        { field: "pickup_point", value: 123 },
        { field: "delivery_point", value: "" },
        { field: "delivery_point", value: "   " },
        { field: "delivery_point", value: 123 }
    ])(
        "debe devolver 400 si $field contiene un valor incorrecto",
        async ({ field, value }) => {

            // Sustituir el campo por un valor incorrecto
            const invalidTripBody = {
                ...validTripBody,
                [field]: value
            };

            // Realizar la petición
            const response = await request(app)
                .post("/test/trips")
                .send(invalidTripBody);

            // Comprobar el código y formato del error
            expect(response.status).toBe(400);
            expect(response.body).toEqual({
                error: expect.any(String)
            });

            // Comprobar que no se ha ejecutado el controlador
            expect(testController).not.toHaveBeenCalled();
        }
    );


    // ---------------------- VALIDACIÓN DEL FORMATO DE FECHAS -------------------- //

    it.each([
        { field: "departure_at", value: 123 },
        { field: "departure_at", value: "hola" },
        { field: "departure_at", value: "2027-01-12" },
        { field: "departure_at", value: "2027-01-12T07:00:00" },
        { field: "departure_at", value: "2027-02-30T07:00:00Z" },

        { field: "arrival_at", value: 123 },
        { field: "arrival_at", value: "hola" },
        { field: "arrival_at", value: "2027-01-12" },
        { field: "arrival_at", value: "2027-01-12T12:30:00" },
        { field: "arrival_at", value: "2027-02-30T12:30:00Z" }
    ])(
        "debe devolver 400 si $field tiene el valor $value",
        async ({ field, value }) => {

            // Sustituir la fecha válida por una incorrecta
            const invalidTripBody = {
                ...validTripBody,
                [field]: value
            };

            // Realizar la petición
            const response = await request(app)
                .post("/test/trips")
                .send(invalidTripBody);

            // Comprobar el código y formato del error
            expect(response.status).toBe(400);
            expect(response.body).toEqual({
                error: expect.any(String)
            });

            // Comprobar que no se ha ejecutado el controlador
            expect(testController).not.toHaveBeenCalled();
        }
    );


    it("debe admitir fechas con desplazamiento horario", async () => {

        // Preparar fechas con una diferencia horaria respecto a UTC
        const tripBody: CreateTripBody = {
            ...validTripBody,
            departure_at: "2027-01-12T08:00:00+01:00",
            arrival_at: "2027-01-12T13:30:00+01:00"
        };

        // Realizar la petición
        const response = await request(app)
            .post("/test/trips")
            .send(tripBody);

        // Comprobar que las fechas son admitidas
        expect(response.status).toBe(200);

        // Comprobar que se mantienen como cadenas de texto
        expect(response.body).toEqual(tripBody);

        // Comprobar que el controlador se ha ejecutado
        expect(testController).toHaveBeenCalledTimes(1);
    });


    // ---------------------- GESTIÓN DE VARIOS ERRORES -------------------- //

    it("debe devolver los mensajes de varios campos incorrectos", async () => {
    
        // Preparar datos con dos campos incorrectos
        const invalidTripBody = {
            ...validTripBody,
            origin_id: "1057",
            pickup_point: "   "
        };
    
        // Realizar la petición
        const response = await request(app)
            .post("/test/trips")
            .send(invalidTripBody);
    
        // Comprobar el código HTTP
        expect(response.status).toBe(400);
    
        // Comprobar que se devuelven ambos mensajes de validación
        expect(response.body).toEqual({
            error: "El identificador del municipio de origen debe ser un número; El punto de recogida es obligatorio"
        });
    
        // Comprobar que no se ha ejecutado el controlador
        expect(testController).not.toHaveBeenCalled();
    });

});



// ---------------------- TESTS DEL VALIDATOR DE MIS VIAJES -------------------- //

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



// ---------------------- TESTS DEL VALIDATOR DE EDICIÓN -------------------- //

describe("Validator de edición de viajes", () => {

    const tripId = 21;
    const url = `/test/trips/${tripId}`;

    beforeEach(() => {

        // Limpiar las llamadas del controlador antes de cada test
        testController.mockClear();
    });



    // ---------------------- ACTUALIZACIONES VÁLIDAS -------------------- //

    // Comprobar que todos los campos se pueden enviar individualmente
    it.each(Object.entries(validTripBody))(
        "debe permitir modificar únicamente el campo %s",
        async (field, value) => {

            // Preparar una actualización con un único campo
            const tripBody = {
                [field]: value
            };

            // Realizar la petición
            const response = await request(app)
                .patch(url)
                .send(tripBody);

            // Comprobar que se permite la actualización parcial
            expect(response.status).toBe(200);
            expect(response.body).toEqual(tripBody);

            // Comprobar que se ha ejecutado el controlador
            expect(testController).toHaveBeenCalledTimes(1);
        }
    );


    it("debe permitir modificar varios campos simultáneamente", async () => {

        const response = await request(app)
            .patch(url)
            .send(validTripBody);

        expect(response.status).toBe(200);
        expect(response.body).toEqual(validTripBody);
        expect(testController).toHaveBeenCalledTimes(1);
    });


    it("debe eliminar los espacios de los puntos de recogida y entrega", async () => {

        const response = await request(app)
            .patch(url)
            .send({
                pickup_point: "   Nuevo almacén de Bilbao   ",
                delivery_point: "   Nuevo almacén de Madrid   "
            });

        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            pickup_point: "Nuevo almacén de Bilbao",
            delivery_point: "Nuevo almacén de Madrid"
        });

        expect(testController).toHaveBeenCalledTimes(1);
    });


    it("debe permitir modificar el precio mínimo a cero", async () => {

        const response = await request(app)
            .patch(url)
            .send({
                min_price_cents: 0
            });

        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            min_price_cents: 0
        });

        expect(testController).toHaveBeenCalledTimes(1);
    });



    // ---------------------- IDENTIFICADOR DEL VIAJE -------------------- //

    it.each([
        "0",
        "-1",
        "1.5",
        "abc",
        "2147483648"
    ])(
        "debe devolver 400 si el identificador del viaje es %s",
        async (invalidId) => {

            // Realizar una petición con un identificador incorrecto
            const response = await request(app)
                .patch(`/test/trips/${invalidId}`)
                .send({
                    capacity_l: 3500
                });

            expect(response.status).toBe(400);

            expect(response.body).toEqual({
                error: "El identificador del viaje debe ser un entero positivo válido"
            });

            expect(testController).not.toHaveBeenCalled();
        }
    );



    // ---------------------- VALIDACIÓN DEL BODY -------------------- //

    it("debe devolver 400 cuando el body está vacío", async () => {

        const response = await request(app)
            .patch(url)
            .send({});

        expect(response.status).toBe(400);

        expect(response.body).toEqual({
            error: "Debes indicar al menos un campo para modificar"
        });

        expect(testController).not.toHaveBeenCalled();
    });


    it("debe devolver 400 cuando no se envía un body", async () => {

        const response = await request(app)
            .patch(url);

        expect(response.status).toBe(400);

        expect(response.body).toEqual({
            error: expect.any(String)
        });

        expect(testController).not.toHaveBeenCalled();
    });


    it("debe devolver 400 cuando el body es un array", async () => {

        const response = await request(app)
            .patch(url)
            .set("Content-Type", "application/json")
            .send('[{"capacity_l": 3500}]');

        expect(response.status).toBe(400);

        expect(response.body).toEqual({
            error: "El cuerpo de la petición debe ser un objeto JSON"
        });

        expect(testController).not.toHaveBeenCalled();
    });



    // ---------------------- CAMPOS NO EDITABLES -------------------- //

    it.each([
        { field: "id", value: 30 },
        { field: "carrier_id", value: 5 },
        { field: "status", value: "completed" },
        { field: "created_at", value: "2027-01-01T10:00:00Z" },
        { field: "updated_at", value: "2027-01-01T10:00:00Z" },
        { field: "unknown_field", value: "Prueba" }
    ])(
        "debe impedir modificar el campo $field",
        async ({ field, value }) => {

            const response = await request(app)
                .patch(url)
                .send({
                    [field]: value
                });

            expect(response.status).toBe(400);

            expect(response.body).toEqual({
                error: "La petición contiene campos que no se pueden modificar"
            });

            expect(testController).not.toHaveBeenCalled();
        }
    );


    it("debe rechazar una petición que combina campos editables y no editables", async () => {

        const response = await request(app)
            .patch(url)
            .send({
                capacity_l: 3500,
                status: "completed"
            });

        expect(response.status).toBe(400);

        expect(response.body).toEqual({
            error: "La petición contiene campos que no se pueden modificar"
        });

        expect(testController).not.toHaveBeenCalled();
    });



    // ---------------------- VALORES INCORRECTOS -------------------- //

    // Comprobar que los campos opcionales se validan cuando se envían
    it.each([
        { field: "origin_id", value: 0 },
        { field: "destination_id", value: "4455" },
        { field: "capacity_l", value: "3500" },
        { field: "capacity_l", value: null },
        { field: "capacity_l", value: 0 },
        { field: "capacity_g", value: 2.5 },
        { field: "capacity_g", value: 2_147_483_648 },
        { field: "capacity_g", value: [1500000] },
        { field: "price_per_m3_cents", value: 0 },
        { field: "min_price_cents", value: -1 },
        { field: "pickup_point", value: "   " },
        { field: "delivery_point", value: 123 },
        { field: "departure_at", value: "2027-01-12T07:00:00" },
        { field: "arrival_at", value: "2027-02-30T12:30:00Z" },
        { field: "arrival_at", value: null }
    ])(
        "debe devolver 400 si $field contiene un valor incorrecto",
        async ({ field, value }) => {

            // Enviar únicamente el campo con un valor inválido
            const response = await request(app)
                .patch(url)
                .send({
                    [field]: value
                });

            expect(response.status).toBe(400);

            expect(response.body).toEqual({
                error: expect.any(String)
            });

            expect(testController).not.toHaveBeenCalled();
        }
    );



    // ---------------------- INDEPENDENCIA DE VALIDACIONES -------------------- //

    it("debe mantener los campos obligatorios en la publicación de viajes", async () => {

        // Comprobar que la edición permite enviar un único campo
        const updateResponse = await request(app)
            .patch(url)
            .send({
                capacity_l: 3500
            });

        expect(updateResponse.status).toBe(200);

        // Limpiar las llamadas anteriores del controlador
        testController.mockClear();

        // Intentar publicar un viaje con los mismos datos incompletos
        const publishResponse = await request(app)
            .post("/test/trips")
            .send({
                capacity_l: 3500
            });

        // Comprobar que los campos siguen siendo obligatorios al publicar
        expect(publishResponse.status).toBe(400);
        expect(testController).not.toHaveBeenCalled();
    });

    // ---------------------- CONFIRMACIÓN DEL RECHAZO DE SOLICITUDES -------------------- //
    
    // Comprobar que se aceptan identificadores válidos
    it.each([
        { ids: [5] },
        { ids: [5, 6, 7] },
        { ids: [1, 2_147_483_647] }
    ])(
        "debe aceptar la confirmación con los identificadores $ids",
        async ({ ids }) => {
        
            const tripBody = {
                departure_at: validTripBody.departure_at,
                confirm_pending_rejection_ids: ids
            };
        
            // Realizar una petición de edición con confirmación
            const response = await request(app)
                .patch(url)
                .send(tripBody);
        
            // Comprobar que se acepta la petición
            expect(response.status).toBe(200);
        
            // Comprobar que se conservan los datos recibidos
            expect(response.body).toEqual(tripBody);
        
            expect(testController).toHaveBeenCalledTimes(1);
        }
    );
    
    
    // Comprobar que no es suficiente enviar únicamente la confirmación
    it("debe rechazar una confirmación sin campos para modificar", async () => {
    
        const response = await request(app)
            .patch(url)
            .send({
                confirm_pending_rejection_ids: [5, 6]
            });
        
        expect(response.status).toBe(400);
        
        expect(response.body).toEqual({
            error: "Debes indicar al menos un campo para modificar"
        });
    
        expect(testController).not.toHaveBeenCalled();
    });
    
    
    
    // ---------------------- FORMATOS DE CONFIRMACIÓN INCORRECTOS -------------------- //
    
    // Comprobar que la confirmación es un array no vacío
    it.each([
        { value: null },
        { value: true },
        { value: 5 },
        { value: "5" },
        { value: { id: 5 } },
        { value: [] }
    ])(
        "debe rechazar un formato de confirmación incorrecto: $value",
        async ({ value }) => {
        
            const response = await request(app)
                .patch(url)
                .send({
                    departure_at: validTripBody.departure_at,
                    confirm_pending_rejection_ids: value
                });
            
            expect(response.status).toBe(400);
            
            expect(response.body).toEqual({
                error: "La confirmación debe contener una lista de identificadores de reservas"
            });
        
            expect(testController).not.toHaveBeenCalled();
        }
    );
    
    
    
    // ---------------------- IDENTIFICADORES DE RESERVAS INCORRECTOS -------------------- //
    
    // Comprobar que todos los identificadores son enteros positivos válidos
    it.each([
        { ids: [0] },
        { ids: [-5] },
        { ids: [2.5] },
        { ids: ["5"] },
        { ids: [null] },
        { ids: [true] },
        { ids: [{ id: 5 }] },
        { ids: [[5]] },
        { ids: [2_147_483_648] },
        { ids: [5, 0] },
        { ids: [5, 5] }
    ])(
        "debe rechazar identificadores de reservas incorrectos: $ids",
        async ({ ids }) => {
        
            const response = await request(app)
                .patch(url)
                .send({
                    departure_at: validTripBody.departure_at,
                    confirm_pending_rejection_ids: ids
                });
            
            expect(response.status).toBe(400);
            
            expect(response.body).toEqual({
                error: "Los identificadores de las reservas deben ser enteros positivos válidos y no estar repetidos"
            });
        
            expect(testController).not.toHaveBeenCalled();
        }
    );
    
    
    
    // ---------------------- SEGURIDAD DE LA CONFIRMACIÓN -------------------- //
    
    it("no debe permitir modificar campos protegidos aunque se confirme el rechazo", async () => {
    
        const response = await request(app)
            .patch(url)
            .send({
                departure_at: validTripBody.departure_at,
                confirm_pending_rejection_ids: [5, 6],
                status: "completed"
            });
        
        expect(response.status).toBe(400);
        
        expect(response.body).toEqual({
            error: "La petición contiene campos que no se pueden modificar"
        });
    
        expect(testController).not.toHaveBeenCalled();
    });

});


// ---------------------- CANCELACIÓN DE VIAJES -------------------- //

describe("Validador de cancelación de viajes", () => {

    // Crear una aplicación de prueba aislando el validador
    const app = express();

    app.use(express.json());

    // Crear un controlador simulado para devolver los datos validados
    const testController: RequestHandler = (req, res) => {
    
        const data = matchedData(req, {
            locations: ["body"]
        });
    
        res.status(200).json(data);
    };
    
    
    // Registrar la ruta de prueba de cancelación
    app.post(
        "/test/trips/cancel",
        cancelTripValidator,
        validateRequest,
        testController
    );

    app.use(errorHandler);



    // ---------------------- DATOS VÁLIDOS -------------------- //

    it("debe aceptar un motivo de cancelación válido", async () => {

        const response = await request(app)
            .post("/test/trips/cancel")
            .send({
                cancel_description: "Avería en el vehículo"
            });

        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            cancel_description: "Avería en el vehículo"
        });
    });


    it("debe eliminar los espacios de los extremos del motivo", async () => {

        const response = await request(app)
            .post("/test/trips/cancel")
            .send({
                cancel_description: "  Avería en el vehículo  "
            });

        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            cancel_description: "Avería en el vehículo"
        });
    });



    // ---------------------- CAMPO OBLIGATORIO -------------------- //

    it("debe rechazar una petición sin motivo de cancelación", async () => {

        const response = await request(app)
            .post("/test/trips/cancel")
            .send({});

        expect(response.status).toBe(400);

        expect(response.body).toEqual({
            error: "El motivo de la cancelación debe ser un texto"
        });
    });



    // ---------------------- TIPOS INVÁLIDOS -------------------- //

    it.each([
        { value: null },
        { value: 123 },
        { value: true },
        { value: [] },
        { value: {} },
        { value: ["Avería en el vehículo"] }
    ])(
        "debe rechazar un motivo que no sea un texto: $value",
        async ({ value }) => {

            const response = await request(app)
                .post("/test/trips/cancel")
                .send({
                    cancel_description: value
                });

            expect(response.status).toBe(400);

            expect(response.body).toEqual({
                error: "El motivo de la cancelación debe ser un texto"
            });
        }
    );



    // ---------------------- TEXTOS VACÍOS -------------------- //

    it.each([
        "",
        "   ",
        "\t\n"
    ])(
        "debe rechazar un motivo vacío o compuesto únicamente por espacios",
        async (value) => {

            const response = await request(app)
                .post("/test/trips/cancel")
                .send({
                    cancel_description: value
                });

            expect(response.status).toBe(400);

            expect(response.body).toEqual({
                error: "Debes introducir un motivo de la cancelación"
            });
        }
    );

});