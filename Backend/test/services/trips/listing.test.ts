import { describe, it, expect, vi, beforeEach } from "vitest";
import { getMyTrips } from "../../../src/services/trip.service.ts";
import { findMyTrips } from "../../../src/repositories/trip.repository.ts";
import type { MyTripsFilters } from "../../../src/types/trip.types.ts";
import { carrierId, buildTestTrip } from "./helpers.ts";


// ---------------------- MOCKS -------------------- //

// Aislar el servicio de Trips del repositorio y del servicio de reservas
vi.mock("../../../src/repositories/trip.repository.ts", async () =>
    (await import("./mocks.ts")).mockTripRepository()
);

vi.mock("../../../src/services/booking.service.ts", async () =>
    (await import("./mocks.ts")).mockBookingService()
);


describe("Servicio de consulta de mis viajes", () => {

    // Filtros predeterminados que debe recibir el repositorio
    const defaultFilters: MyTripsFilters = {
        page: 1,
        limit: 20,
        sort_by: "departure_at",
        sort_order: "desc"
    };


    const createdTrip = buildTestTrip();

    beforeEach(() => {

        // Reiniciar los mocks antes de cada test
        vi.resetAllMocks();

        // Simular una consulta sin resultados
        vi.mocked(findMyTrips).mockResolvedValue({
            rows: [],
            count: 0
        });
    });


    // ---------------------- VALIDACIÓN DE LOS FILTROS -------------------- //

    it("debe devolver 400 si la fecha inicial es posterior a la final", async () => {

        await expect(
            getMyTrips(carrierId, {
                departure_from: new Date("2027-01-31T00:00:00.000Z"),
                departure_to: new Date("2027-01-01T00:00:00.000Z")
            })
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 400
        });

        // Comprobar que no se realiza la consulta
        expect(findMyTrips).not.toHaveBeenCalled();
    });


    it("debe permitir que las fechas inicial y final sean iguales", async () => {

        const departureAt = new Date("2027-01-15T10:00:00.000Z");

        await getMyTrips(carrierId, {
            departure_from: departureAt,
            departure_to: departureAt
        });

        expect(findMyTrips).toHaveBeenCalledWith(
            carrierId,
            {
                ...defaultFilters,
                departure_from: departureAt,
                departure_to: departureAt
            }
        );
    });


    it.each(["completed", "cancelled", "in_transit"] as const)(
        "debe devolver 400 si se solicitan viajes futuros con estado %s",
        async (status) => {

            await expect(
                getMyTrips(carrierId, {
                    upcoming: true,
                    status
                })
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 400
            });

            expect(findMyTrips).not.toHaveBeenCalled();
        }
    );


    it("debe permitir consultar viajes futuros en estado published", async () => {

        await getMyTrips(carrierId, {
            upcoming: true,
            status: "published"
        });

        expect(findMyTrips).toHaveBeenCalledWith(
            carrierId,
            {
                ...defaultFilters,
                upcoming: true,
                status: "published"
            }
        );
    });


    // ---------------------- VALORES PREDETERMINADOS -------------------- //

    it("debe aplicar los valores predeterminados si no se reciben filtros", async () => {

        await getMyTrips(carrierId);

        // Comprobar que el repositorio recibe los valores predeterminados
        expect(findMyTrips).toHaveBeenCalledWith(
            carrierId,
            defaultFilters
        );
    });


    it("debe conservar los filtros y opciones proporcionados", async () => {

        const filters: MyTripsFilters = {
            status: "completed",
            origin_id: 1057,
            destination_id: 4455,
            page: 2,
            limit: 10,
            sort_by: "destination",
            sort_order: "asc"
        };

        await getMyTrips(carrierId, filters);

        expect(findMyTrips).toHaveBeenCalledWith(
            carrierId,
            filters
        );
    });


    it("debe completar únicamente los filtros que no se proporcionan", async () => {

        await getMyTrips(carrierId, {
            status: "completed",
            page: 3
        });

        expect(findMyTrips).toHaveBeenCalledWith(
            carrierId,
            {
                ...defaultFilters,
                status: "completed",
                page: 3
            }
        );
    });


    // ---------------------- RESPUESTA PAGINADA -------------------- //

    it("debe devolver los viajes y la información de paginación", async () => {

        // Simular los resultados obtenidos del repositorio
        vi.mocked(findMyTrips).mockResolvedValue({
            rows: [createdTrip],
            count: 65
        });

        const result = await getMyTrips(carrierId);

        // Comprobar la estructura de la respuesta
        expect(result).toEqual({
            data: [createdTrip],
            pagination: {
                page: 1,
                limit: 20,
                total: 65,
                total_pages: 4
            }
        });
    });


    it("debe calcular las páginas utilizando el límite solicitado", async () => {

        vi.mocked(findMyTrips).mockResolvedValue({
            rows: [createdTrip],
            count: 25
        });

        const result = await getMyTrips(carrierId, {
            page: 3,
            limit: 10
        });

        expect(result).toEqual({
            data: [createdTrip],
            pagination: {
                page: 3,
                limit: 10,
                total: 25,
                total_pages: 3
            }
        });
    });


    it("debe devolver un array vacío si no existen viajes", async () => {

        const result = await getMyTrips(carrierId);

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


    it("debe devolver un array vacío si la página supera el total de páginas", async () => {

        // Simular que existen viajes, pero no en la página solicitada
        vi.mocked(findMyTrips).mockResolvedValue({
            rows: [],
            count: 25
        });

        const result = await getMyTrips(carrierId, {
            page: 10,
            limit: 20
        });

        expect(result).toEqual({
            data: [],
            pagination: {
                page: 10,
                limit: 20,
                total: 25,
                total_pages: 2
            }
        });
    });


    // ---------------------- GESTIÓN DE ERRORES -------------------- //

    it("debe propagar los errores producidos por el repositorio", async () => {

        // Simular un error inesperado durante la consulta
        vi.mocked(findMyTrips).mockRejectedValue(
            new Error("Error de conexión")
        );

        await expect(
            getMyTrips(carrierId)
        ).rejects.toThrow("Error de conexión");
    });


    it.each([
        { upcoming: true },
        { upcoming: false, status: "completed" }
    ] satisfies Partial<MyTripsFilters>[])("debe aceptar filtros compatibles: %j", async (filters) => {

        await getMyTrips(carrierId, filters);

        expect(findMyTrips).toHaveBeenCalledWith(
            carrierId,
            { ...defaultFilters, ...filters }
        );
    });
});
