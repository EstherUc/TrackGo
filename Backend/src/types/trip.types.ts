import type { TripStatus } from "../models/trip.model.ts";
import type Trip from "../models/trip.model.ts";

// ---------------------- PUBLICACIÓN DE VIAJES -------------------- //

// Datos recibidos en el body de la petición para publicar un viaje
export type CreateTripBody = {
    origin_id: number;           // ID del municipio de origen
    destination_id: number;      // ID del municipio de destino
    pickup_point: string;        // Punto concreto de recogida
    delivery_point: string;      // Punto concreto de entrega
    departure_at: string;        // Fecha y hora de salida en formato ISO: AAAA-MM-DDThh:mm:ss
    arrival_at: string;          // Fecha y hora de llegada en formato ISO: AAAA-MM-DDThh:mm:ss
    capacity_l: number;          // Capacidad disponible en litros
    capacity_g: number;          // Capacidad disponible en gramos
    price_per_m3_cents: number;  // Precio por metro cúbico en céntimos
    min_price_cents: number;     // Precio mínimo por reserva en céntimos
};


//Datos preparados por el backend para crear un viaje en la bd
export type CreateTripData = 
    Omit<CreateTripBody, "departure_at" | "arrival_at"> & {
                                                            carrier_id: number; //id del transportista
                                                            departure_at: Date; //fecha salida convertida a Date
                                                            arrival_at: Date;   // fecha llegada convertida a Date
                                                        }



// ---------------------- CONSULTA DE MIS VIAJES -------------------- //

// Campos permitidos para ordenar los viajes
export type MyTripsSortBy = "departure_at" | "origin" | "destination";


// Dirección de ordenación
export type MyTripsSortOrder = "asc" | "desc";


// Filtros y opciones para consultar los viajes del transportista
export type MyTripsFilters = {

    status?: TripStatus;                //Filtrar por estado del viaje
    origin_id?: number;                 //Filtrar por municipio de origen.
    destination_id?: number;            //Filtrar por municipio de destino

    departure_from?: Date;              //Fecha mínima de salida
    departure_to?: Date;                //Fecha máxima de salida

    upcoming?: boolean;                 //Mostrar únicamente viajes publicados cuya salida sea futura

    page: number;                       //Página solicitada
    limit: number;                      //Número de resultados por página

    sort_by: MyTripsSortBy;             //Campo por el que ordenar
    sort_order: MyTripsSortOrder;       //Dirección de ordenación
};


// Parámetros validados recibidos en la query de la petición
export type MyTripsQuery = {
    status?: TripStatus;                // Estado del viaje
    origin_id?: string;                 // ID del municipio de origen
    destination_id?: string;            // ID del municipio de destino
    departure_from?: string;            // Fecha y hora mínima de salida en formato ISO: AAAA-MM-DDThh:mm:ss
    departure_to?: string;              // Fecha y hora máxima de salida en formato ISO: AAAA-MM-DDThh:mm:ss
    upcoming?: string;                  // Filtrar viajes futuros ("true" o "false")
    page?: string;                      // Número de página solicitada
    limit?: string;                     // Número de resultados por página
    sort_by?: MyTripsSortBy;            // Campo por el que ordenar los viajes
    sort_order?: MyTripsSortOrder;      // Dirección de la ordenación
};


// ---------------------- EDICIÓN DE VIAJES -------------------- //

//Datos recibidos en el body para modificar un viaje. Todos los campos son opcionales porque la edición es parcial
export type UpdateTripBody = Partial<CreateTripBody> & { confirm_pending_rejection_ids?: number[]; }; // y array de Ids de las solicitudes cuyo rechazo acepta el transportista

//Datos preparados por el backend para actualizar el viaje en la bd (excluyendo el id del transportista)
export type UpdateTripData = Partial<Omit<CreateTripData, "carrier_id">>;

// Aviso generado durante la edición de un viaje
export type UpdateTripWarning = {
    code: "PENDING_BOOKINGS_WITH_INSUFFICIENT_CAPACITY"; // Código del aviso
    message: string;        // Mensaje informativo para el transportista
    booking_ids: number[];  // Identificadores de las solicitudes afectadas
};

// Respuesta cuando una edición requiere confirmar el rechazo de solicitudes
export type UpdateTripConfirmation = {
    requires_confirmation: true;
    code: "PENDING_BOOKINGS_WILL_BE_REJECTED";
    error: string;
    booking_ids: number[];
};


// Posibles resultados de la edición de un viaje. (Viaje actualizado y posibles avisos o mensaje, código e identificadores de las solicitudes afectadas)
export type UpdateTripResult = { data: Trip; warnings: UpdateTripWarning[]; } | UpdateTripConfirmation;


// ---------------------- CANCELACIÓN DE VIAJES -------------------- //

// Datos necesarios para cancelar un viaje
export type CancelTripBody = { cancel_description: string; }; // Motivo obligatorio de la cancelación


// ---------------------- CAMBIOS DE ESTADO -------------------- //

// Datos permitidos para actualizar el estado de un viaje
export type UpdateTripStatusData = { status: "cancelled"; cancel_description: string } | { status: "in_transit" | "completed"; cancel_description?: never };