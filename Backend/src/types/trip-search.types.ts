// ---------------------- BÚSQUEDA PÚBLICA DE VIAJES -------------------- //

// Filtros y opciones para buscar viajes publicados y futuros
export type TripSearchFilters = {

    origin_id?: number;                 // ID del municipio exacto de origen
    destination_id?: number;            // ID del municipio exacto de destino

    departure_from?: Date;              // Fecha mínima de salida (incluida)
    departure_to?: Date;                // Fecha máxima de salida (incluida)

    min_volume_l?: number;              // Volumen mínimo disponible en litros (P1-05)
    min_weight_g?: number;              // Peso mínimo disponible en gramos (P1-05)

    page: number;                       // Página solicitada
    limit: number;                      // Número de resultados por página
};


// Parámetros validados recibidos en la query de la petición
export type TripSearchQuery = {

    origin_id?: string;                 // ID del municipio de origen
    destination_id?: string;            // ID del municipio de destino

    departure_from?: string;            // Fecha y hora mínima de salida en formato ISO 8601 con zona horaria
    departure_to?: string;              // Fecha y hora máxima de salida en formato ISO 8601 con zona horaria

    min_volume_l?: string;              // Volumen mínimo disponible en litros
    min_weight_g?: string;              // Peso mínimo disponible en gramos

    page?: string;                      // Número de página solicitada
    limit?: string;                     // Número de resultados por página
};
