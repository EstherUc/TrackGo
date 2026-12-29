import { Trip, User, Location } from "../models/models.ts";
import type { TripSearchFilters } from "../types/trip-search.types.ts";
import type { InferAttributes, OrderItem, WhereOptions } from "sequelize";
import { Op } from "sequelize";


// Campos públicos del viaje que devuelve el buscador
const PUBLIC_TRIP_ATTRIBUTES = [
    "id",
    "pickup_point",
    "delivery_point",
    "departure_at",
    "arrival_at",
    "capacity_l",
    "capacity_g",
    "price_per_m3_cents",
    "min_price_cents",
    "status"
];


// ---------------------- CONDICIONES DE BÚSQUEDA -------------------- //

// Preparar las condiciones de la búsqueda pública.
// P1-12 (proximidad) podrá añadir aquí las condiciones de radio sin rehacer la consulta.
function buildPublicTripSearchConditions(
    filters: TripSearchFilters,
    now: Date
): WhereOptions<InferAttributes<Trip>>[] {

    // Solo viajes publicados cuya salida todavía no ha llegado
    const conditions: WhereOptions<InferAttributes<Trip>>[] = [
        { status: "published" },
        { departure_at: { [Op.gt]: now } }
    ];

    // Filtrar por municipio exacto de origen
    if (filters.origin_id !== undefined) {
        conditions.push({ origin_id: filters.origin_id });
    }

    // Filtrar por municipio exacto de destino
    if (filters.destination_id !== undefined) {
        conditions.push({ destination_id: filters.destination_id });
    }

    // Filtrar por fecha mínima de salida
    if (filters.departure_from !== undefined) {
        conditions.push({ departure_at: { [Op.gte]: filters.departure_from } });
    }

    // Filtrar por fecha máxima de salida
    if (filters.departure_to !== undefined) {
        conditions.push({ departure_at: { [Op.lte]: filters.departure_to } });
    }

    return conditions;
}


// ---------------------- ORDENACIÓN -------------------- //

// Ordenar por la salida más próxima, con el id como desempate estable.
// P1-12 podrá anteponer aquí el orden por distancia.
function buildPublicTripSearchOrder(): OrderItem[] {

    return [
        ["departure_at", "ASC"],
        ["id", "ASC"]
    ];
}


// ---------------------- BÚSQUEDA PÚBLICA -------------------- //

// BUSCAR viajes publicados y futuros aplicando filtros, ordenación y paginación en la base de datos
async function findPublicTrips(filters: TripSearchFilters) {

    const conditions = buildPublicTripSearchConditions(filters, new Date());

    const order = buildPublicTripSearchOrder();

    // Calcular cuántos registros debemos omitir
    const offset = (filters.page - 1) * filters.limit;


    return await Trip.findAndCountAll({

        attributes: PUBLIC_TRIP_ATTRIBUTES,

        // Aplicar todas las condiciones conjuntamente
        where: {
            [Op.and]: conditions
        },

        include: [
            {
                model: Location,
                as: "origin",
                attributes: ["id", "name", "province"]
            },
            {
                model: Location,
                as: "destination",
                attributes: ["id", "name", "province"]
            },
            {
                // Solo datos públicos del transportista: nunca password_hash, email ni datos de verificación
                model: User,
                as: "carrier",
                attributes: ["id", "name", "company_name"]
            }
        ],

        order,
        limit: filters.limit,
        offset
    });
}


export {
    findPublicTrips
};
