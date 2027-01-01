import { describe, it, expect, vi, beforeEach } from "vitest";
import { publishTrip } from "../../../src/services/trip.service.ts";
import { createTrip } from "../../../src/repositories/trip.repository.ts";
import type { CreateTripBody } from "../../../src/types/trip.types.ts";
import type { Transaction } from "sequelize";
import { carrierId, validTripBody, expectedTripData, buildTestTrip } from "./helpers.ts";


// ---------------------- MOCKS -------------------- //

// Aislar el servicio de Trips del repositorio y del servicio de reservas
vi.mock("../../../src/repositories/trip.repository.ts", async () =>
    (await import("./mocks.ts")).mockTripRepository()
);

vi.mock("../../../src/services/booking.service.ts", async () =>
    (await import("./mocks.ts")).mockBookingService()
);


describe("Servicio de publicación de viajes", () => {

    beforeEach(() => {

        // Reiniciar los mocks antes de cada test
        vi.resetAllMocks();
    });


    const createdTrip = buildTestTrip();

    // ---------------------- VALIDACIÓN DE FECHAS -------------------- //

    describe("Validación de las fechas del viaje", () => {

        it.each(["departure_at", "arrival_at"] as const)(
            "debe devolver 400 si la fecha %s no es válida",
            async (field) => {

                // Copiar los datos válidos y modificar únicamente la fecha que queremos probar
                const invalidTripBody: CreateTripBody = {
                    ...validTripBody,
                    [field]: "fecha-invalida"
                };

                // Comprobar que el servicio rechaza los datos
                await expect(
                    publishTrip(invalidTripBody, carrierId)
                ).rejects.toMatchObject({
                    name: "HttpError",
                    status: 400
                });

                // Comprobar que no se ha intentado crear el viaje
                expect(createTrip).not.toHaveBeenCalled();
            }
        );


        it("debe devolver 400 si la salida está en el pasado", async () => {

            // Preparar una fecha de salida correspondiente al día anterior
            const pastDepartureAt = new Date(
                Date.now() - 24 * 60 * 60 * 1000
            ).toISOString();

            // Copiar los datos válidos y sustituir la fecha de salida
            const invalidTripBody: CreateTripBody = {
                ...validTripBody,
                departure_at: pastDepartureAt
            };

            // Comprobar que no se permite publicar un viaje con salida en el pasado
            await expect(
                publishTrip(invalidTripBody, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 400
            });

            // Comprobar que no se ha intentado crear el viaje
            expect(createTrip).not.toHaveBeenCalled();
        });


        it("debe devolver 400 si la llegada es anterior a la salida", async () => {

            // Convertir la fecha de salida en un objeto Date
            const departureAt = new Date(validTripBody.departure_at);

            // Crear una fecha de llegada una hora antes de la salida
            const invalidArrivalAt = new Date(
                departureAt.getTime() - 60 * 60 * 1000
            ).toISOString();

            // Sustituir únicamente la fecha de llegada
            const invalidTripBody: CreateTripBody = {
                ...validTripBody,
                arrival_at: invalidArrivalAt
            };

            // Comprobar que el servicio rechaza el orden incorrecto de las fechas
            await expect(
                publishTrip(invalidTripBody, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 400
            });

            // Comprobar que no se ha intentado crear el viaje
            expect(createTrip).not.toHaveBeenCalled();
        });


        it("debe devolver 400 si la llegada es igual a la salida", async () => {

            // Establecer la misma fecha de salida y llegada
            const invalidTripBody: CreateTripBody = {
                ...validTripBody,
                arrival_at: validTripBody.departure_at
            };

            // Comprobar que no se permite un viaje sin duración
            await expect(
                publishTrip(invalidTripBody, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 400
            });

            // Comprobar que no se ha intentado crear el viaje
            expect(createTrip).not.toHaveBeenCalled();
        });


    });


    // ---------------------- PUBLICACIÓN CORRECTA -------------------- //

    it("debe publicar un viaje cuando los datos son válidos", async () => {

        // Simular que el repositorio crea correctamente el viaje
        vi.mocked(createTrip).mockResolvedValue(createdTrip);

        // Ejecutar el servicio de publicación
        const result = await publishTrip(validTripBody, carrierId);

        // Comprobar que se ha llamado una sola vez al repositorio
        expect(createTrip).toHaveBeenCalledTimes(1);

        // Comprobar que el repositorio recibe los datos correctamente preparados
        expect(createTrip).toHaveBeenCalledWith(
            expectedTripData,
            undefined
        );

        // Comprobar que el servicio devuelve el viaje creado
        expect(result).toBe(createdTrip);
    });

    it("debe transmitir la transacción al repositorio", async () => {

        // Simular un objeto de transacción
        const transaction = {} as Transaction;

        vi.mocked(createTrip).mockResolvedValue(createdTrip);

        // Publicar el viaje proporcionando una transacción
        const result = await publishTrip(
            validTripBody,
            carrierId,
            transaction
        );

        // Comprobar que la creación del viaje recibe la misma transacción
        expect(createTrip).toHaveBeenCalledWith(
            expectedTripData,
            transaction
        );

        // Comprobar que se devuelve el viaje creado
        expect(result).toBe(createdTrip);
    });

    // ---------------------- SEGURIDAD Y ERRORES -------------------- //

    it("debe ignorar los campos protegidos que se reciban junto a los datos del viaje", async () => {

        const body = {
            ...validTripBody,
            id: 999,
            carrier_id: 999,
            status: "completed",
            cancel_description: "Motivo no permitido"
        };

        vi.mocked(createTrip).mockResolvedValue(createdTrip);

        await publishTrip(body, carrierId);

        expect(createTrip).toHaveBeenCalledWith(expectedTripData, undefined);
    });

    it("debe rechazar una fecha de salida que coincide con el momento actual", async () => {

        vi.useFakeTimers();

        try {
            vi.setSystemTime(new Date(validTripBody.departure_at));

            await expect(publishTrip(validTripBody, carrierId)).rejects.toMatchObject({
                status: 400,
                message: "La fecha de salida debe ser futura"
            });

            expect(createTrip).not.toHaveBeenCalled();

        } finally {
            vi.useRealTimers();
        }
    });

    it("debe propagar los errores producidos al crear el viaje", async () => {

        const error = new Error("Error al crear el viaje");
        vi.mocked(createTrip).mockRejectedValue(error);

        await expect(publishTrip(validTripBody, carrierId)).rejects.toBe(error);
    });
});
