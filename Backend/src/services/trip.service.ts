import { createTrip, findTripPublisherById } from "../repositories/trip.repository.ts";
import type { CreateTripBody, CreateTripData } from "../types/trip.types.ts";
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




export{
    publishTrip
}
