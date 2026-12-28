import type {
    Booking,
    CreateBookingData,
    UpdateBookingData
} from "../types/booking.types.ts";

// ---------------------- CONFIGURACIÓN ---------------------- //

const API_URL = import.meta.env.VITE_API_URL;


// ---------------------- PETICIÓN HTTP ---------------------- //

const request = async <T>(
    endpoint: string,
    options: RequestInit = {}
): Promise<T> => {

    const response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
            ...options.headers
        }
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Ha ocurrido un error en la petición");
    }

    return data as T;
};


// ---------------------- CONSULTAR RESERVAS ---------------------- //

// Obtener todas las reservas del usuario autenticado
export const getBookings = async (): Promise<Booking[]> => {
    return await request<Booking[]>("/bookings");
};


// Obtener una reserva por su ID
export const getBookingById = async (id: number): Promise<Booking> => {
    return await request<Booking>(`/bookings/${id}`);
};


// ---------------------- CREAR RESERVAS ---------------------- //

// Crear una nueva reserva
export const createBooking = async (
    bookingData: CreateBookingData
): Promise<Booking> => {

    return await request<Booking>("/bookings", {
        method: "POST",
        body: JSON.stringify(bookingData)
    });
};


// ---------------------- MODIFICAR RESERVAS ---------------------- //

// Modificar una reserva pendiente
export const updateBooking = async (
    id: number,
    bookingData: UpdateBookingData
): Promise<Booking> => {

    return await request<Booking>(`/bookings/${id}`, {
        method: "PATCH",
        body: JSON.stringify(bookingData)
    });
};


// ---------------------- CAMBIAR ESTADO DE RESERVAS ---------------------- //

// Confirmar una reserva
export const confirmBooking = async (id: number): Promise<Booking> => {
    return await request<Booking>(`/bookings/${id}/confirm`, {
        method: "PATCH"
    });
};


// Cancelar una reserva
export const cancelBooking = async (id: number): Promise<Booking> => {
    return await request<Booking>(`/bookings/${id}/cancel`, {
        method: "PATCH"
    });
};


// Rechazar una reserva
export const rejectBooking = async (id: number): Promise<Booking> => {
    return await request<Booking>(`/bookings/${id}/reject`, {
        method: "PATCH"
    });
};
