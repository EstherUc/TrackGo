import type { BookingStatus } from "../models/booking.model.ts";

// ---------------------- ROLES ---------------------- //

export type UserRole = "client" | "carrier" | "admin";


// ---------------------- DATOS DE RESERVAS ---------------------- //

// Datos necesarios para crear una reserva
export interface CreateBookingData {
    trip_id: number;
    cargo_description: string;
    volume_l: number;
    weight_g: number;
}

// Datos modificables de una reserva
export interface UpdateBookingData {
    cargo_description: string;
    volume_l: number;
    weight_g: number;
}

// Datos modificables de una cancelación
export interface CancelBookingData {
    cancel_description: string;
}


// ---------------------- CAPACIDAD ---------------------- //

// Volumen y peso comprometidos por las reservas de un viaje
export interface BookingCapacity {
    volume_l: number;
    weight_g: number;
}


// ---------------------- RESERVAS PENDIENTES ---------------------- //

// Datos necesarios para identificar las reservas pendientes
export interface PendingBooking {
    id: number;
    volume_l: number;
    weight_g: number;
}


// ---------------------- TRANSICIONES DE ESTADO ---------------------- //

// Estados que pueden actualizarse mediante operaciones internas de Trips
export type TripBookingTransition = {
    from: BookingStatus;
    to: BookingStatus;
};