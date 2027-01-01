// ---------------------- ESTADOS ---------------------- //
export type BookingStatus =
    | "pending"
    | "confirmed"
    | "rejected"
    | "cancelled"
    | "in_transit"
    | "delivered";

export type TripStatus =
    | "published"
    | "in_transit"
    | "completed"
    | "cancelled";

export type UserRole = "client" | "carrier" | "admin";

export type VerificationStatus = "pending" | "verified" | "rejected";


// ---------------------- DATOS DE USUARIO ---------------------- //
//No se incluye la contraseña hash
export interface BookingUser {
    id: number;
    name: string;
    company_name: string | null;
    email: string;
    role: UserRole;
    verification_status: VerificationStatus | null;
    verified_by: number | null;
    created_at: string;
}

// ---------------------- DATOS DEL VIAJE ---------------------- //
export interface BookingTrip {
    id: number;
    carrier_id: number;
    origin_id: number;
    destination_id: number;
    pickup_point: string;
    delivery_point: string;
    departure_at: string;
    arrival_at: string;
    capacity_l: number;
    capacity_g: number;
    price_per_m3_cents: number;
    min_price_cents: number;
    status: TripStatus;
    created_at: string;
    updated_at: string;
    carrier: BookingUser;   //Datos del usuario transportista
}


// ---------------------- DATOS DE RESERVAS ---------------------- //
// Datos enviados para crear una reserva
export interface CreateBookingData {
    trip_id: number;
    cargo_description: string;
    volume_l: number;
    weight_g: number;
}

// Datos enviados para modificar una reserva
export interface UpdateBookingData {
    cargo_description: string;
    volume_l: number;
    weight_g: number;
}

// Datos enviados para cancelar una reserva
export interface CancelBookingData{
    cancel_description: string;
}


// ---------------------- RESPUESTA DEL BACKEND ---------------------- //
export interface Booking {
    id: number;
    trip_id: number;
    client_id: number;
    cargo_description: string;
    volume_l: number;
    weight_g: number;
    total_price_cents: number;
    status: BookingStatus;
    cancel_description: string | null;
    created_at: string;
    updated_at: string;
    trip: BookingTrip;      //Datos del viaje
    client: BookingUser;    //Datos del usuario cliente
}