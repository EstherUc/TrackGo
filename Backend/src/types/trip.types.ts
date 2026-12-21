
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