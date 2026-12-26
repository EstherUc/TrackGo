import { createTrip, findTripPublisherById, findMyTrips } from "../repositories/trip.repository.ts";
import type { CreateTripBody, CreateTripData, MyTripsFilters } from "../types/trip.types.ts";
import type { Transaction } from "sequelize";
import { HttpError } from "../utils/HttpError.ts";


// ---------------------- PERMISOS DE PUBLICACIÓN -------------------- //


// Comprobar que el usuario puede publicar viajes
async function checkTripPublisher(userId: number, transaction?: Transaction) {
    
    const user = await findTripPublisherById(userId,transaction); // consultar los datos del usuario

    // Comprobar que el usuario existe
    if (!user) {
        throw new HttpError(401, "El usuario no existe");
    }

    // Comprobar que el usuario es transportista
    if (user.role !== "carrier") {
        throw new HttpError( 403, "Solo los transportistas pueden publicar viajes");
    }

    // Comprobar que el transportista está verificado
    if (user.verification_status !== "verified") {
        throw new HttpError( 403, "El transportista debe estar verificado para publicar viajes" );
    }

    return user.id; // retornamos el id del transportista autorizado

}


// ---------------------- PUBLICAR VIAJE -------------------- //

// Publicar un viaje aplicando las reglas de negocio
async function publishTrip(body: CreateTripBody, userId: number, transaction?: Transaction) {
    
    const carrierId = await checkTripPublisher(userId, transaction); // comprobar permisos y obtener id transportista autorizado

    //convertir las fechas recibidas del body en obj Date
    const departureAt = new Date(body.departure_at);
    const arrivalAt = new Date(body.arrival_at);


    //Comprobar que las fechas convertidas son válidas
    if(Number.isNaN(departureAt.getTime()) || Number.isNaN(arrivalAt.getTime()) ){  //Si la fecha es inválida devuelve un NaN
        throw new HttpError(400, "Las fechas del viaje no son válidas");
    }

    //Comprobar que la fecha de salida es posterior al momento actual
    if(departureAt.getTime() <= Date.now()){
        throw new HttpError(400,"La fecha de salida debe ser futura");
    }

    //Comprobar que la llegada es posterior a la salida
    if(arrivalAt.getTime() <= departureAt.getTime()){
        throw new HttpError(400, "La fecha de llegada debe ser posterior a la de salida");
    }

    //Preparar los datos permitidos para crear el viaje
    const tripData: CreateTripData = {
        carrier_id: carrierId,
        origin_id: body.origin_id,
        destination_id: body.destination_id,
        pickup_point: body.pickup_point,
        delivery_point: body.delivery_point,
        departure_at: departureAt,
        arrival_at: arrivalAt,
        capacity_l: body.capacity_l,
        capacity_g: body.capacity_g,
        price_per_m3_cents: body.price_per_m3_cents,
        min_price_cents: body.min_price_cents
    }

    return await createTrip(tripData,transaction); // crear el viaje mediante el repositorio

}


// ---------------------- CONSULTAR MIS VIAJES -------------------- //

//Consultar los viajes propios de un transportista
async function getMyTrips(userId: number, filters: Partial<MyTripsFilters> = {}){
    
    const user = await findTripPublisherById(userId); // Recuperar los datos del usuario

    if(!user){
        throw new HttpError(401, "El usuario no existe");
    }

    if(user.role !== "carrier"){
        throw new HttpError(403, "Solo los transportistas pueden consultar sus propios viajes");
    }

    // ---------------------- REGLAS DE LOS FILTROS -------------------- //

    //Comprobar que el intervalo de fechas es válido
    if(
        filters.departure_from !== undefined &&
        filters.departure_to !== undefined &&
        filters.departure_from.getTime() > filters.departure_to.getTime()
    ){
        throw new HttpError(400, "La fecha inicial no puede ser posterior a la fecha final");
    }

    //Comprobar que el filtro de viajes futuros es compatible con el estado
    if(
        filters.upcoming === true &&
        filters.status !== undefined &&
        filters.status !== "published"
    ){
        throw new HttpError(400, "El filtro de viajes futuros solo es compatible con el estado published");
    }


    // ---------------------- VALORES PREDETERMINADOS -------------------- //

    //Preparar los filtros definitivos para el repositorio
    const queryFilters: MyTripsFilters = {
        ...filters,  //copia las propiedades recibidas
        page: filters.page ?? 1,
        limit: filters.limit ?? 20,
        sort_by: filters.sort_by ?? "departure_at",
        sort_order: filters.sort_order ?? "desc"
    };


     // ---------------------- CONSULTAR VIAJES -------------------- //

    //Obtener los viajes de la página solicitada y el total de resultados
    const { rows, count } = await findMyTrips(user.id, queryFilters);


    // ---------------------- RESPUESTA PAGINADA -------------------- //

    return {
        data: rows,
        pagination: {
            page: queryFilters.page,
            limit: queryFilters.limit,
            total: count,
            total_pages: Math.ceil(count / queryFilters.limit)
        }
    };



}





export{
    publishTrip,
    getMyTrips
}
