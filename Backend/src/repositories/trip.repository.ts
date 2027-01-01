import { Trip, Location } from "../models/models.ts";
import type { CreateTripData, MyTripsFilters, UpdateTripData, UpdateTripStatusData } from "../types/trip.types.ts"; // para crear el viaje
import type { InferAttributes, Transaction, WhereOptions, OrderItem } from "sequelize";
import { Op } from "sequelize";


// ---------------------- CREAR VIAJE -------------------- //

// CREAR un nuevo viaje en la bd
async function createTrip(data: CreateTripData, transaction?: Transaction){

    // Insertar el viaje en la tabla trips
    return await Trip.create(data, { transaction });
}


// ---------------------- CONSULTAR MIS VIAJES -------------------- //

// Construir las condiciones de búsqueda de los viajes del transportista
function buildMyTripsWhere( carrierId: number, filters: MyTripsFilters): WhereOptions<InferAttributes<Trip>> {

    // Consultar únicamente los viajes propios del transportista
    const conditions: WhereOptions<InferAttributes<Trip>>[] = [
        { carrier_id: carrierId }
    ];

    //Filtrar por estado del viaje
    if(filters.status !== undefined){ 
        conditions.push({status: filters.status});
    }

    //Filtrar por municipio de origen
    if (filters.origin_id !== undefined) {
        conditions.push({origin_id: filters.origin_id });
    }

    // Filtrar por municipio de destino
    if (filters.destination_id !== undefined) {
        conditions.push({ destination_id: filters.destination_id });
    }

    // Filtrar por fecha mínima de salida
    if (filters.departure_from !== undefined) {
        conditions.push({ departure_at: {
                [Op.gte]: filters.departure_from
            }
        });
    }

    // Filtrar por fecha máxima de salida
    if (filters.departure_to !== undefined) {
        conditions.push({ departure_at: {
                                            [Op.lte]: filters.departure_to
                                        }
        });
    }

    // Filtrar únicamente los viajes publicados y futuros
    if (filters.upcoming === true) {
        conditions.push({status: "published", departure_at: {
                                                                [Op.gt]: new Date()
                                                            }
        });
    }

    return { [Op.and]: conditions };
}


// Preparar la ordenación de los viajes
function buildMyTripsOrder(filters: MyTripsFilters): OrderItem[] {

    const direction = filters.sort_order === "asc" ? "ASC" : "DESC";

    let orderBy: OrderItem;

    switch (filters.sort_by) {

        case "origin":
            orderBy = [{ model: Location, as: "origin" }, "name", direction];
            break;

        case "destination":
            orderBy = [{ model: Location, as: "destination" }, "name", direction];
            break;

        default:
            orderBy = ["departure_at", direction];
    }

    // Añadir un criterio de desempate
    return [orderBy, ["id", "DESC"]];
}

//CONSULTAR viajes de un transportista aplicando filtros, ordenación y paginación
async function findMyTrips(carrierId: number, filters: MyTripsFilters) {

    const offset = (filters.page - 1) * filters.limit;

    return await Trip.findAndCountAll({

        where: buildMyTripsWhere(carrierId, filters),

        // Recuperar los municipios asociados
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
            }
        ],

        order: buildMyTripsOrder(filters),

        limit: filters.limit,
        offset
    });
}


// ---------------------- EDITAR VIAJE -------------------- //

//Buscar un viaje por su ID y bloquear su fila durante la transacción
async function findTripByIdForUpdate(tripId: number, transaction: Transaction){
    
    return await Trip.findByPk(tripId, {
        transaction,
        lock: transaction.LOCK.UPDATE
    });
}

//Actualizar los datos del viaje dentro de la misma transacción
async function updateTrip(trip: Trip, data:UpdateTripData, transaction: Transaction){
    
    return await trip.update(data,{transaction});
}


// ---------------------- CAMBIOS DE ESTADO DEL VIAJE -------------------- //

// Actualizar el estado del viaje dentro de la misma transacción
async function updateTripStatus( trip: Trip, data: UpdateTripStatusData, transaction: Transaction) {

    return await trip.update(data, { transaction });
}





export {
    createTrip,
    findMyTrips,
    findTripByIdForUpdate,
    updateTrip,
    updateTripStatus
}