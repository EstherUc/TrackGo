import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { getMyTrips } from "../../../src/services/trip.service.ts";
import { HttpError } from "../../../src/utils/HttpError.ts";
import { createTestApp, carrierId, invalidUserIds, createdTrip } from "./helpers.ts";


// ---------------------- MOCKS -------------------- //

// Simular el servicio de viajes para aislar el controlador
vi.mock("../../../src/services/trip.service.ts", () => ({
    publishTrip: vi.fn(),
    getMyTrips: vi.fn(),
    updateTrip: vi.fn(),
    cancelTrip: vi.fn(),
    startTrip: vi.fn(),
    completeTrip: vi.fn()
}));


describe("Controlador de consulta de mis viajes", () => {

    const myTripsResult = {
        data: [createdTrip],
        pagination: {
            page: 1,
            limit: 20,
            total: 1,
            total_pages: 1
        }
    };

    beforeEach(() => {

        // Reiniciar los mocks antes de cada test
        vi.resetAllMocks();
    });


    // ---------------------- IDENTIFICACIÓN DEL USUARIO -------------------- //

    it("debe devolver 401 si el usuario no está autenticado", async () => {

        // Crear una aplicación sin usuario autenticado
        const app = createTestApp();

        // Realizar una petición de consulta
        const response = await request(app)
            .get("/test/trips/my-trips");

        // Comprobar el código y mensaje del error
        expect(response.status).toBe(401);
        expect(response.body).toEqual({
            error: "No autorizado"
        });

        // Comprobar que no se ha ejecutado el servicio
        expect(getMyTrips).not.toHaveBeenCalled();
    });


    it.each(invalidUserIds)(
        "debe devolver 401 si el identificador es $value",
        async ({ value }) => {

            // Crear una aplicación con un identificador incorrecto
            const app = createTestApp({ id: value });

            // Realizar la petición
            const response = await request(app)
                .get("/test/trips/my-trips");

            // Comprobar que el usuario no está autorizado
            expect(response.status).toBe(401);
            expect(response.body).toEqual({
                error: "No autorizado"
            });

            // Comprobar que no se ha ejecutado el servicio
            expect(getMyTrips).not.toHaveBeenCalled();
        }
    );


    // ---------------------- CONSULTA CORRECTA -------------------- //

    it("debe devolver 200 y los viajes paginados cuando no se reciben filtros", async () => {

        // Crear una aplicación con un usuario autenticado
        const app = createTestApp({ id: carrierId });

        // Simular que el servicio devuelve los viajes
        vi.mocked(getMyTrips).mockResolvedValue(myTripsResult);

        // Realizar una petición sin parámetros de consulta
        const response = await request(app)
            .get("/test/trips/my-trips");

        // Comprobar el código HTTP y la respuesta paginada
        expect(response.status).toBe(200);
        expect(response.body).toEqual(
            JSON.parse(JSON.stringify(myTripsResult))
        );

        // Comprobar que el servicio se ejecuta una sola vez
        expect(getMyTrips).toHaveBeenCalledTimes(1);

        // Comprobar que recibe el usuario autenticado y los filtros vacíos
        expect(getMyTrips).toHaveBeenCalledWith(
            carrierId,
            {}
        );
    });


    it("debe devolver 200 cuando el transportista no tiene viajes", async () => {

        // Crear una aplicación con un usuario autenticado
        const app = createTestApp({ id: carrierId });

        // Preparar una respuesta sin viajes
        const emptyResult = {
            data: [],
            pagination: {
                page: 1,
                limit: 20,
                total: 0,
                total_pages: 0
            }
        };

        // Simular que el servicio no encuentra viajes
        vi.mocked(getMyTrips).mockResolvedValue(emptyResult);

        // Realizar la petición
        const response = await request(app)
            .get("/test/trips/my-trips");

        // Comprobar que devuelve una respuesta correcta y vacía
        expect(response.status).toBe(200);
        expect(response.body).toEqual(emptyResult);

        // Comprobar que se ha ejecutado el servicio
        expect(getMyTrips).toHaveBeenCalledTimes(1);
        expect(getMyTrips).toHaveBeenCalledWith(carrierId, {});
    });


    // ---------------------- CONVERSIÓN DE FILTROS -------------------- //

    it("debe convertir los parámetros recibidos a los tipos que necesita el servicio", async () => {

        // Crear una aplicación con un usuario autenticado
        const app = createTestApp({ id: carrierId });

        // Preparar una respuesta correspondiente a la página solicitada
        const paginatedResult = {
            ...myTripsResult,
            pagination: {
                page: 2,
                limit: 10,
                total: 11,
                total_pages: 2
            }
        };

        // Simular la respuesta del servicio
        vi.mocked(getMyTrips).mockResolvedValue(paginatedResult);

        // Realizar una petición con todos los filtros
        const response = await request(app)
            .get("/test/trips/my-trips")
            .query({
                status: "published",
                origin_id: "1057",
                destination_id: "4455",
                departure_from: "2027-01-01T00:00:00+01:00",
                departure_to: "2027-01-31T23:59:59+01:00",
                upcoming: "true",
                page: "2",
                limit: "10",
                sort_by: "destination",
                sort_order: "asc"
            });

        // Comprobar que se devuelve una respuesta correcta
        expect(response.status).toBe(200);
        expect(response.body).toEqual(
            JSON.parse(JSON.stringify(paginatedResult))
        );

        // Comprobar que el servicio se ejecuta una sola vez
        expect(getMyTrips).toHaveBeenCalledTimes(1);

        // Comprobar que el servicio recibe los filtros con los tipos correctos
        expect(getMyTrips).toHaveBeenCalledWith(
            carrierId,
            {
                status: "published",
                origin_id: 1057,
                destination_id: 4455,
                departure_from: new Date("2027-01-01T00:00:00+01:00"),
                departure_to: new Date("2027-01-31T23:59:59+01:00"),
                upcoming: true,
                page: 2,
                limit: 10,
                sort_by: "destination",
                sort_order: "asc"
            }
        );
    });


    it("debe convertir correctamente upcoming false a un booleano", async () => {

        // Crear una aplicación con un usuario autenticado
        const app = createTestApp({ id: carrierId });

        // Simular la respuesta del servicio
        vi.mocked(getMyTrips).mockResolvedValue(myTripsResult);

        // Realizar una petición con el filtro upcoming desactivado
        const response = await request(app)
            .get("/test/trips/my-trips")
            .query({
                upcoming: "false"
            });

        // Comprobar que la petición se realiza correctamente
        expect(response.status).toBe(200);

        // Comprobar que el servicio recibe false y no una cadena de texto
        expect(getMyTrips).toHaveBeenCalledWith(
            carrierId,
            {
                upcoming: false
            }
        );
    });


    // ---------------------- SEGURIDAD DEL CONTROLADOR -------------------- //

    it("no debe utilizar un identificador de la query como autenticación", async () => {

        // Crear una aplicación sin usuario autenticado
        const app = createTestApp();

        // Enviar identificadores mediante los parámetros de consulta
        const response = await request(app)
            .get("/test/trips/my-trips")
            .query({
                carrier_id: carrierId,
                userId: carrierId
            });

        // Comprobar que el usuario sigue sin estar autorizado
        expect(response.status).toBe(401);
        expect(response.body).toEqual({
            error: "No autorizado"
        });

        // Comprobar que no se ha ejecutado el servicio
        expect(getMyTrips).not.toHaveBeenCalled();
    });


    it("debe ignorar los parámetros de consulta no contemplados en el validator", async () => {

        // Crear una aplicación con un usuario autenticado
        const app = createTestApp({ id: carrierId });

        // Simular la respuesta del servicio
        vi.mocked(getMyTrips).mockResolvedValue(myTripsResult);

        // Enviar filtros válidos y parámetros adicionales no permitidos
        const response = await request(app)
            .get("/test/trips/my-trips")
            .query({
                status: "published",
                carrier_id: 99,
                userId: 99,
                unknown_field: "prueba"
            });

        // Comprobar que la petición se realiza correctamente
        expect(response.status).toBe(200);

        // Comprobar que solo se utiliza el identificador del usuario autenticado
        // y los filtros contemplados en el validator
        expect(getMyTrips).toHaveBeenCalledWith(
            carrierId,
            {
                status: "published"
            }
        );
    });


    // ---------------------- VALIDACIÓN DE LA PETICIÓN -------------------- //

    it("no debe ejecutar el servicio cuando existen filtros inválidos", async () => {

        // Crear una aplicación con un usuario autenticado
        const app = createTestApp({ id: carrierId });

        // Realizar una petición con un número de página inválido
        const response = await request(app)
            .get("/test/trips/my-trips")
            .query({
                page: "0"
            });

        // Comprobar el código y mensaje del error
        expect(response.status).toBe(400);
        expect(response.body).toEqual({
            error: "El número de página debe ser un entero positivo válido"
        });

        // Comprobar que no se ha ejecutado el servicio
        expect(getMyTrips).not.toHaveBeenCalled();
    });


    // ---------------------- ERRORES DEL SERVICIO -------------------- //

    it.each([
        {
            status: 401,
            message: "Error de autenticación simulado"
        },
        {
            status: 403,
            message: "Error de permisos simulado"
        },
        {
            status: 400,
            message: "La fecha inicial no puede ser posterior a la fecha final"
        }
    ])(
        "debe gestionar correctamente un error $status del servicio",
        async ({ status, message }) => {

            // Crear una aplicación con un usuario autenticado
            const app = createTestApp({ id: carrierId });

            // Simular que el servicio lanza un error personalizado
            vi.mocked(getMyTrips).mockRejectedValue(
                new HttpError(status, message)
            );

            // Realizar la petición
            const response = await request(app)
                .get("/test/trips/my-trips");

            // Comprobar que se conserva el código HTTP y el mensaje
            expect(response.status).toBe(status);
            expect(response.body).toEqual({
                error: message
            });

            // Comprobar que se ha ejecutado el servicio
            expect(getMyTrips).toHaveBeenCalledTimes(1);
        }
    );


    it("debe devolver 500 ante un error inesperado del servicio", async () => {

        // Crear una aplicación con un usuario autenticado
        const app = createTestApp({ id: carrierId });

        // Evitar mostrar en consola el error provocado por el test
        const consoleSpy = vi.spyOn(console, "error")
            .mockImplementation(() => {});

        try {

            // Simular un error inesperado del servicio
            vi.mocked(getMyTrips).mockRejectedValue(
                new Error("Detalle interno de prueba")
            );

            // Realizar la petición
            const response = await request(app)
                .get("/test/trips/my-trips");

            // Comprobar el código HTTP de error interno
            expect(response.status).toBe(500);

            // Comprobar que no se exponen detalles internos
            expect(response.body).toEqual({
                error: "Error interno del servidor"
            });

            // Comprobar que se ha ejecutado el servicio
            expect(getMyTrips).toHaveBeenCalledTimes(1);

        } finally {

            // Restaurar el comportamiento original de console.error
            consoleSpy.mockRestore();
        }
    });

    it("debe conservar los filtros parciales sin incorporar valores predeterminados", async () => {

        const app = createTestApp({ id: carrierId });
        vi.mocked(getMyTrips).mockResolvedValue(myTripsResult);

        const response = await request(app)
            .get("/test/trips/my-trips")
            .query({ limit: "10" });

        expect(response.status).toBe(200);
        expect(getMyTrips).toHaveBeenCalledTimes(1);
        expect(getMyTrips).toHaveBeenCalledWith(carrierId, { limit: 10 });
    });

});
