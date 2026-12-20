import User from "./user.model.ts";
import Location from "./location.model.ts";
import Trip from "./trip.model.ts";
import Booking from "./booking.model.ts";


// ---------------------- USER Y TRIP -------------------- //

// (1:N) - Un transportista puede publicar varios viajes (User -> Trip)
User.hasMany(Trip, {
    foreignKey: "carrier_id",
    as: "trips",
    onDelete: "RESTRICT",
    onUpdate: "NO ACTION"
});

// (N:1) Cada viaje pertenece a un único transportista (Trip -> User)
Trip.belongsTo(User, {
    foreignKey: "carrier_id",
    as: "carrier",
    onDelete: "RESTRICT",
    onUpdate: "NO ACTION"
});



// ---------------------- LOCATION Y TRIP (ORIGEN) -------------------- //

// (1:N) - Un municipio puede ser el origen de varios viajes (Location -> Trip)
Location.hasMany(Trip, {
    foreignKey: "origin_id",
    as: "originTrips",
    onDelete: "RESTRICT",
    onUpdate: "NO ACTION"
});

// (N:1) - Cada viaje tiene un único municipio de origen (Trip -> Location)
Trip.belongsTo(Location, {
    foreignKey: "origin_id",
    as: "origin",
    onDelete: "RESTRICT",
    onUpdate: "NO ACTION"
});



// ---------------------- LOCATION Y TRIP (DESTINO) -------------------- //

// (1:N) - Un municipio puede ser el destino de varios viajes (Location -> Trip)
Location.hasMany(Trip, {
    foreignKey: "destination_id",
    as: "destinationTrips",
    onDelete: "RESTRICT",
    onUpdate: "NO ACTION"
});

// (N:1) - Cada viaje tiene un único municipio de destino (Trip -> Location)
Trip.belongsTo(Location, {
    foreignKey: "destination_id",
    as: "destination",
    onDelete: "RESTRICT",
    onUpdate: "NO ACTION"
});



// ---------------------- TRIP Y BOOKING -------------------- //

// (1:N) - Un viaje puede tener varias reservas (Trip -> Booking)
Trip.hasMany(Booking, {
    foreignKey: "trip_id",
    as: "bookings",
    onDelete: "RESTRICT",
    onUpdate: "NO ACTION"
});

// (N:1) - Cada reserva pertenece a un único viaje (Booking -> Trip)
Booking.belongsTo(Trip, {
    foreignKey: "trip_id",
    as: "trip",
    onDelete: "RESTRICT",
    onUpdate: "NO ACTION"
});



// ---------------------- USER Y BOOKING -------------------- //

// (1:N) - Un cliente puede realizar varias reservas (User -> Booking)
User.hasMany(Booking, {
    foreignKey: "client_id",
    as: "bookings",
    onDelete: "RESTRICT",
    onUpdate: "NO ACTION"
});

// (N:1) - Cada reserva pertenece a un único cliente (Booking -> User)
Booking.belongsTo(User, {
    foreignKey: "client_id",
    as: "client",
    onDelete: "RESTRICT",
    onUpdate: "NO ACTION"
});



// ---------------------- USER Y USER (VERIFICACIÓN) -------------------- //

// (1:N) - Un administrador puede revisar a varios transportistas (User -> User)
User.hasMany(User, {
    foreignKey: "verified_by",
    as: "reviewedCarriers",
    onDelete: "RESTRICT",
    onUpdate: "NO ACTION"
});

// (N:1) - Cada transportista puede tener un único administrador verificador (User -> User)
User.belongsTo(User, {
    foreignKey: "verified_by",
    as: "verifier",
    onDelete: "RESTRICT",
    onUpdate: "NO ACTION"
});




export {
    User,
    Location,
    Trip,
    Booking
};