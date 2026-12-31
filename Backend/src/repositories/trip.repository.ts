import { Trip, User, Location } from "../models/models.ts";
import type { TripStatus } from "../models/trip.model.ts";
import type { CreateTripData, MyTripsFilters, UpdateTripData } from "../types/trip.types.ts"; // para crear el viaje
import type { InferAttributes, Transaction, WhereOptions, OrderItem } from "sequelize";
import { Op } from "sequelize";


// ---------------------- CREAR VIAJE -------------------- //

// CREAR un nuevo viaje en la bd
async function createTrip(data: CreateTripData, transaction?: Transaction){

    // Insertar el viaje en la tabla trips
    return await Trip.create(data, { transaction });
}


// ---------------------- CONSULTAR USUARIO -------------------- //

// BUSCAR usuario por ID. (Obtener los datos del usuario que quiere publicar un viaje)
async function findTripPublisherById( userId: number, transaction?: Transaction){

    return await User.findByPk(userId, {
        attributes: ["id", "role", "verification_status"],  //utilizamos attributes porque no necesitamos recuperar todos los datos
        transaction
    });
}


// ---------------------- CONSULTAR MIS VIAJES -------------------- //

//CONSULTAR viajes de un transportista aplicando filtros, ordenación y paginación
async function findMyTrips(carrierId: number, filters: MyTripsFilters){

    //Preparar condiciones de busquedas:

    //Consultar SOLO los viajes que pertenecen al transportista
    const conditions: WhereOptions<InferAttributes<Trip>>[] = [{carrier_id: carrierId}];

    // ---------------------- FILTROS -------------------- //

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


    // ---------------------- ORDENACIÓN -------------------- //

    const direction = filters.sort_order === "asc" ? "ASC" : "DESC";

    const order: OrderItem[] = [];

    // Ordenar alfabéticamente por municipio de origen
    if (filters.sort_by === "origin") {
        order.push([ 
            { model: Location, as: "origin" }, 
            "name", 
            direction 
        ]);

    // Ordenar alfabéticamente por municipio de destino
    } else if (filters.sort_by === "destination") {
        order.push([
            { model: Location, as: "destination" },
            "name",
            direction
        ]);

    // Ordenar por fecha de salida
    } else {

        order.push([
            "departure_at",
            direction
        ]);
    }


    order.push(["id","DESC"]); //Creiterio de desempate en la ordenación


    // ---------------------- PAGINACIÓN -------------------- //

    // Calcular cuántos registros debemos omitir
    const offset = (filters.page - 1) * filters.limit;


    // ---------------------- CONSULTA -------------------- //

    return await Trip.findAndCountAll({

        // Aplicar todas las condiciones conjuntamente
        where: {
            [Op.and]: conditions
        },

        // Recuperar los datos de los municipios asociados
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

        order,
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

//Actualiza el estado del viaje dentro de la misma transacción
async function updateTripStatus(trip: Trip, status: TripStatus, transaction: Transaction, cancelDescription?: string){

    //Guardar el motivo cuando se cancela el viaje
    if(status === "cancelled" && cancelDescription !== undefined){
        return await trip.update({status, cancel_description: cancelDescription}, {transaction});
    }
    
    return await trip.update({status}, {transaction});
}





export {
    createTrip,
    findTripPublisherById,
    findMyTrips,
    findTripByIdForUpdate,
    updateTrip,
    updateTripStatus
}