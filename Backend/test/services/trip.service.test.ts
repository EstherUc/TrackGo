import { describe, it, expect, vi, beforeEach } from "vitest";

import { publishTrip } from "../../src/services/trip.service.ts";

import {
    createTrip,
    findTripPublisherById
} from "../../src/repositories/trip.repository.ts";

import type { CreateTripBody, CreateTripData } from "../../src/types/trip.types.ts";

import { User, Trip } from "../../src/models/models.ts";

import type {
    UserRole,
    VerificationStatus
} from "../../src/models/user.model.ts";

import type { Transaction } from "sequelize";




// ---------------------- MOCKS -------------------- //

// Simular las funciones del repositorio para no realizar consultas a la base de datos
vi.mock("../../src/repositories/trip.repository.ts", () => ({
    createTrip: vi.fn(),
    findTripPublisherById: vi.fn()
}));



// ---------------------- DATOS DE PRUEBA -------------------- //

// Identificador del transportista
const carrierId = 2;

// Obtener la fecha y hora actuales
const now = Date.now();

// Crear los datos válidos para publicar un viaje
const validTripBody: CreateTripBody = {
    origin_id: 1057,
    destination_id: 4455,
    pickup_point: "Almacén de Bilbao",
    delivery_point: "Almacén de Madrid",
    departure_at: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
    arrival_at: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
    capacity_l: 2500,
    capacity_g: 1200000,
    price_per_m3_cents: 3500,
    min_price_cents: 1500
};


// Datos que debe recibir el repositorio para crear el viaje
const expectedTripData: CreateTripData = {
    ...validTripBody,
    carrier_id: carrierId,
    departure_at: new Date(validTripBody.departure_at),
    arrival_at: new Date(validTripBody.arrival_at)
};


// Simular el viaje devuelto por el repositorio después de crearlo
const createdTrip = Trip.build({
    ...expectedTripData,
    id: 100,
    status: "published",
    created_at: new Date(),
    updated_at: new Date()
});


// ---------------------- FUNCIONES AUXILIARES -------------------- //

// Construir un usuario de prueba sin guardarlo en la base de datos
function createTestUser(
    role: UserRole,
    verificationStatus: VerificationStatus | null
) {

    return User.build({
        id: carrierId,
        name: "Usuario de prueba",
        company_name: "Empresa de prueba",
        email: "usuario@example.com",
        password_hash: "hash-de-prueba",
        role: role,
        verification_status: verificationStatus,
        verified_by: verificationStatus === "verified" ? 1 : null,
        created_at: new Date()
    });
}



// ---------------------- TESTS DEL SERVICIO -------------------- //

describe("Servicio de publicación de viajes", () => {

    beforeEach(() => {

        // Reiniciar los mocks antes de cada test
        vi.resetAllMocks();
    });


    it("debe devolver un error 401 si el usuario no existe", async () => {

        // Simular que el repositorio no encuentra al usuario
        vi.mocked(findTripPublisherById).mockResolvedValue(null);

        // Comprobar que el servicio lanza el error correspondiente
        await expect(
            publishTrip(validTripBody, carrierId)
        ).rejects.toMatchObject({
            name: "HttpError",
            status: 401
        });

        // Comprobar que se ha consultado al transportista
        expect(findTripPublisherById).toHaveBeenCalledTimes(1);

        // Comprobar que no se ha intentado crear el viaje
        expect(createTrip).not.toHaveBeenCalled();
    });



    // ---------------------- PERMISOS DEL USUARIO -------------------- //

    it.each(["client", "admin"] as const)(
        "debe devolver 403 si el usuario tiene el rol %s",
        async (role) => {

            // Construir un usuario con un rol no permitido
            const user = createTestUser(role, null);

            // Simular que el repositorio encuentra al usuario
            vi.mocked(findTripPublisherById).mockResolvedValue(user);

            // Comprobar que el usuario no tiene permisos para publicar
            await expect(
                publishTrip(validTripBody, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 403
            });

            // Comprobar que no se ha intentado crear el viaje
            expect(createTrip).not.toHaveBeenCalled();
        }
    );


    // ---------------------- VERIFICACIÓN DEL TRANSPORTISTA -------------------- //

    it.each(["pending", "rejected"] as const)(
        "debe devolver 403 si el transportista tiene la verificación %s",
        async (verificationStatus) => {

            // Construir un transportista que no está verificado
            const carrier = createTestUser("carrier", verificationStatus);

            // Simular que el repositorio encuentra al transportista
            vi.mocked(findTripPublisherById).mockResolvedValue(carrier);

            // Comprobar que no puede publicar un viaje
            await expect(
                publishTrip(validTripBody, carrierId)
            ).rejects.toMatchObject({
                name: "HttpError",
                status: 403
            });

            // Comprobar que no se ha intentado crear el viaje
            expect(createTrip).not.toHaveBeenCalled();
        }
    );


    // ---------------------- VALIDACIÓN DE FECHAS -------------------- //

    describe("Validación de las fechas del viaje", () => {

        beforeEach(() => {

            // Simular un transportista con permisos para publicar viajes
            const carrier = createTestUser("carrier", "verified");

            vi.mocked(findTripPublisherById).mockResolvedValue(carrier);
        });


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

        // Construir un transportista verificado
        const carrier = createTestUser("carrier", "verified");

        // Simular que el repositorio encuentra al transportista
        vi.mocked(findTripPublisherById).mockResolvedValue(carrier);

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
        
        // Construir un transportista verificado
        const carrier = createTestUser("carrier", "verified");
        
        // Simular las respuestas del repositorio
        vi.mocked(findTripPublisherById).mockResolvedValue(carrier);
        vi.mocked(createTrip).mockResolvedValue(createdTrip);
        
        // Publicar el viaje proporcionando una transacción
        const result = await publishTrip(
            validTripBody,
            carrierId,
            transaction
        );
    
        // Comprobar que la consulta del usuario recibe la transacción
        expect(findTripPublisherById).toHaveBeenCalledWith(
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
    

});