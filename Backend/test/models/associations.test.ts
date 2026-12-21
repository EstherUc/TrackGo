import { describe, it, expect } from "vitest";
import { User, Location, Trip, Booking } from "../../src/models/models.ts";


// Definición de las asociaciones esperadas
const associations = [

    // ---------------------- USER Y TRIP ---------------------- //

    {
        name: "User -> Trip",
        source: User,
        target: Trip,
        type: "HasMany",
        alias: "trips",
        foreignKey: "carrier_id"
    },
    {
        name: "Trip -> User",
        source: Trip,
        target: User,
        type: "BelongsTo",
        alias: "carrier",
        foreignKey: "carrier_id"
    },


    // ---------------------- LOCATION Y TRIP (ORIGEN) ---------------------- //

    {
        name: "Location -> Trip (origen)",
        source: Location,
        target: Trip,
        type: "HasMany",
        alias: "originTrips",
        foreignKey: "origin_id"
    },
    {
        name: "Trip -> Location (origen)",
        source: Trip,
        target: Location,
        type: "BelongsTo",
        alias: "origin",
        foreignKey: "origin_id"
    },


    // ---------------------- LOCATION Y TRIP (DESTINO) ---------------------- //

    {
        name: "Location -> Trip (destino)",
        source: Location,
        target: Trip,
        type: "HasMany",
        alias: "destinationTrips",
        foreignKey: "destination_id"
    },
    {
        name: "Trip -> Location (destino)",
        source: Trip,
        target: Location,
        type: "BelongsTo",
        alias: "destination",
        foreignKey: "destination_id"
    },


    // ---------------------- TRIP Y BOOKING ---------------------- //

    {
        name: "Trip -> Booking",
        source: Trip,
        target: Booking,
        type: "HasMany",
        alias: "bookings",
        foreignKey: "trip_id"
    },
    {
        name: "Booking -> Trip",
        source: Booking,
        target: Trip,
        type: "BelongsTo",
        alias: "trip",
        foreignKey: "trip_id"
    },


    // ---------------------- USER Y BOOKING ---------------------- //

    {
        name: "User -> Booking",
        source: User,
        target: Booking,
        type: "HasMany",
        alias: "bookings",
        foreignKey: "client_id"
    },
    {
        name: "Booking -> User",
        source: Booking,
        target: User,
        type: "BelongsTo",
        alias: "client",
        foreignKey: "client_id"
    },


    // ---------------------- USER Y USER (VERIFICACIÓN) ---------------------- //

    {
        name: "User -> User (administrador)",
        source: User,
        target: User,
        type: "HasMany",
        alias: "reviewedCarriers",
        foreignKey: "verified_by"
    },
    {
        name: "User -> User (transportista)",
        source: User,
        target: User,
        type: "BelongsTo",
        alias: "verifier",
        foreignKey: "verified_by"
    }
];


// ---------------------- TESTS DE LAS ASOCIACIONES ---------------------- //

describe("Asociaciones de los modelos", () => {

    // Comprobar que todas las asociaciones están correctamente configuradas
    it.each(associations)(
        "debe tener correctamente configurada la asociación $name ($alias)",
        ({ source, target, type, alias, foreignKey }) => {

            // Obtener la asociación registrada en el modelo
            const association = source.associations[alias];

            // Comprobar que existe la asociación
            expect(association).toBeDefined();

            // Comprobar el tipo de relación
            expect(association.associationType).toBe(type);

            // Comprobar el modelo de origen
            expect(association.source).toBe(source);

            // Comprobar el modelo de destino
            expect(association.target).toBe(target);

            // Comprobar el alias
            expect(association.as).toBe(alias);

            // Comprobar la clave foránea
            expect(association.foreignKey).toBe(foreignKey);
        }
    );

});