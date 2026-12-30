import type { Booking, CreateBookingData, UpdateBookingData, CancelBookingData } from "../types/booking.types.ts";

// ---------------------- CONFIGURACIÓN ---------------------- //

const API_URL = import.meta.env.VITE_API_URL;

if (!API_URL) {
    throw new Error("No está configurada la URL del backend");
}

// ---------------------- PETICIÓN HTTP ---------------------- //

const request = async <T>(
    endpoint: string,
    options: RequestInit = {}
): Promise<T> => {
    const response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        credentials: "include", // El login utiliza cookies
        headers: {
            "Content-Type": "application/json",
            // "Authorization": `Bearer ${import.meta.env.VITE_DEV_TOKEN}`, //CAS PRUEBA mientras no tengamos ventana de login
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
const getBookings = async (): Promise<Booking[]> => {
    return await request<Booking[]>("/bookings");
};


// Obtener una reserva por su ID
const getBookingById = async (id: number): Promise<Booking> => {
    return await request<Booking>(`/bookings/${id}`);
};


// ---------------------- CREAR RESERVAS ---------------------- //

// Crear una nueva reserva
const createBooking = async (
    bookingData: CreateBookingData
): Promise<Booking> => {

    return await request<Booking>("/bookings", {
        method: "POST",
        body: JSON.stringify(bookingData)
    });
};


// ---------------------- MODIFICAR RESERVAS ---------------------- //

// Modificar una reserva pendiente
const updateBooking = async (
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
const confirmBooking = async (id: number): Promise<Booking> => {
    return await request<Booking>(`/bookings/${id}/confirm`, {
        method: "PATCH"
    });
};


// Cancelar una reserva
const cancelBooking = async (id: number, bookingData: CancelBookingData): Promise<Booking> => {
    return await request<Booking>(`/bookings/${id}/cancel`, {
        method: "PATCH",
        body: JSON.stringify(bookingData)
    });
};


// Rechazar una reserva
const rejectBooking = async (id: number): Promise<Booking> => {
    return await request<Booking>(`/bookings/${id}/reject`, {
        method: "PATCH"
    });
};

export{
    getBookings,
    getBookingById,
    createBooking,
    updateBooking,
    confirmBooking,
    cancelBooking,
    rejectBooking
}
