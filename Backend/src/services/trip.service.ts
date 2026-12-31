import {
    createTrip,
    findTripPublisherById,
    findMyTrips,
    findTripByIdForUpdate,
    updateTrip as updateTripInRepository,
    updateTripStatus
} from "../repositories/trip.repository.ts";

import type {
    CreateTripBody,
    CreateTripData,
    MyTripsFilters,
    UpdateTripBody,
    UpdateTripData,
    UpdateTripWarning,
    UpdateTripResult
} from "../types/trip.types.ts";

import {
    hasBookingsByTripId,
    getCommittedCapacityByTripId,
    getPendingBookingsByTripId,
    hasConfirmedBookingsByTripId,
    rejectBookingsByTripId,
    startTripBookings,
    completeTripBookings
} from "./booking.service.ts";

import { Transaction } from "sequelize";
import type { Trip } from "../models/models.ts";
import { HttpError } from "../utils/HttpError.ts";
import connection from "../config/db.ts";



// ---------------------- PERMISOS DE PUBLICACIÓN -------------------- //


// ---------------------- PERMISOS DEL TRANSPORTISTA -------------------- //

// Comprobar que el usuario es un transportista verificado
async function checkVerifiedCarrier( userId: number, action: "publicar" | "editar", transaction?: Transaction) {

    const user = await findTripPublisherById(userId, transaction); // Recuperar los datos del usuario

    // Comprobar que el usuario existe
    if (!user) {
        throw new HttpError(401, "El usuario no existe");
    }

    // Comprobar que el usuario es transportista
    if (user.role !== "carrier") {
        throw new HttpError( 403, `Solo los transportistas pueden ${action} viajes`);
    }

    // Comprobar que el transportista está verificado
    if (user.verification_status !== "verified") {
        throw new HttpError( 403, `El transportista debe estar verificado para ${action} viajes`);
    }

    
    return user.id; // Devolver el id del transportista autorizado
}


// ---------------------- VALIDACIÓN DE FECHAS -------------------- //

// Comprobar que las fechas del viaje son válidas
function checkTripDates(departureAt: Date, arrivalAt: Date) {

    //Comprobar que las fechas son válidas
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
}



// ---------------------- PUBLICAR VIAJE -------------------- //

// Publicar un viaje aplicando las reglas de negocio
async function publishTrip(body: CreateTripBody, userId: number, transaction?: Transaction) {
    
    const carrierId = await checkVerifiedCarrier(userId, "publicar", transaction); // comprobar permisos y obtener id transportista autorizado

    //convertir las fechas recibidas del body en obj Date
    const departureAt = new Date(body.departure_at);
    const arrivalAt = new Date(body.arrival_at);
    
    checkTripDates(departureAt, arrivalAt); // Comprobar las fechas convertidas del viaje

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



// ---------------------- EDICIÓN DE VIAJES -------------------- //

// Recuperar y bloquear un viaje comprobando que puede editarse
async function getEditableTrip(tripId: number, userId: number, transaction: Transaction) {

    
    const carrierId = await checkVerifiedCarrier(userId, "editar", transaction); // Comprobar los permisos del transportista   
    const trip = await findTripByIdForUpdate(tripId, transaction ); // Recuperar el viaje y bloquear su fila

    // Comprobar que el viaje existe
    if (!trip) {
        throw new HttpError(404, "El viaje no existe");
    }

    // Comprobar que pertenece al transportista autenticado
    if (trip.carrier_id !== carrierId) {
        throw new HttpError( 403, "Solo puedes editar tus propios viajes");
    }

    // Comprobar que el viaje está publicado
    if (trip.status !== "published") {
        throw new HttpError( 409, "Solo se pueden editar viajes publicados");
    }

    // Comprobar que todavía no ha llegado la fecha de salida
    if (trip.departure_at.getTime() <= Date.now()) {
        throw new HttpError( 409, "No se puede editar un viaje cuya fecha de salida ya ha llegado");
    }

    return trip;
}


// Preparar únicamente los campos que realmente se han modificado
function prepareTripUpdate(trip: Trip, body: UpdateTripBody): UpdateTripData {

    const data: UpdateTripData = {};


    // ---------------------- MUNICIPIOS -------------------- //

    if ( body.origin_id !== undefined && body.origin_id !== trip.origin_id ) {
        data.origin_id = body.origin_id;
    }

    if ( body.destination_id !== undefined && body.destination_id !== trip.destination_id) {
        data.destination_id = body.destination_id;
    }

    // Comprobar los municipios resultantes de la edición
    const originId = data.origin_id ?? trip.origin_id;
    const destinationId = data.destination_id ?? trip.destination_id;

    if (originId === destinationId) {
        throw new HttpError( 400, "El origen y el destino deben ser diferentes");
    }


    // ---------------------- PUNTOS DE RECOGIDA Y ENTREGA -------------------- //

    if ( body.pickup_point !== undefined && body.pickup_point.trim() !== trip.pickup_point) {
        data.pickup_point = body.pickup_point.trim();
    }

    if ( body.delivery_point !== undefined && body.delivery_point.trim() !== trip.delivery_point) {
        data.delivery_point = body.delivery_point.trim();
    }


    // ---------------------- FECHAS -------------------- //

    // Utilizar las nuevas fechas o conservar las existentes
    const departureAt = body.departure_at !== undefined
        ? new Date(body.departure_at)
        : trip.departure_at;

    const arrivalAt = body.arrival_at !== undefined
        ? new Date(body.arrival_at)
        : trip.arrival_at;

    checkTripDates(departureAt, arrivalAt); // Comprobar las fechas resultantes de la edición

    // Comprobar si realmente ha cambiado la fecha de salida
    if (departureAt.getTime() !== trip.departure_at.getTime()) {
        data.departure_at = departureAt;
    }

    // Comprobar si realmente ha cambiado la fecha de llegada
    if (arrivalAt.getTime() !== trip.arrival_at.getTime()) {
        data.arrival_at = arrivalAt;
    }


    // ---------------------- CAPACIDAD -------------------- //

    if ( body.capacity_l !== undefined && body.capacity_l !== trip.capacity_l) {
        data.capacity_l = body.capacity_l;
    }

    if ( body.capacity_g !== undefined && body.capacity_g !== trip.capacity_g) {
        data.capacity_g = body.capacity_g;
    }


    // ---------------------- PRECIOS -------------------- //

    if ( body.price_per_m3_cents !== undefined &&  body.price_per_m3_cents !== trip.price_per_m3_cents) {
        data.price_per_m3_cents = body.price_per_m3_cents;
    }

    if ( body.min_price_cents !== undefined && body.min_price_cents !== trip.min_price_cents) {
        data.min_price_cents = body.min_price_cents;
    }


    return data;
}


// ---------------------- CLASIFICACIÓN DE CAMBIOS -------------------- //

// Comprobar si se modifican las fechas/hora o los puntos del viaje
function hasEssentialChanges(data: UpdateTripData): boolean {

    return (
        data.pickup_point !== undefined ||
        data.delivery_point !== undefined ||
        data.departure_at !== undefined ||
        data.arrival_at !== undefined
    );
}

// Comprobar si se modifican las tarifas del viaje
function hasPriceChanges(data: UpdateTripData): boolean {
    return ( data.price_per_m3_cents !== undefined ||  data.min_price_cents !== undefined );
}

// Comprobar si se reduce alguna de las capacidades del viaje
function hasCapacityReduction( trip: Trip, data: UpdateTripData): boolean {
    return ( ( data.capacity_l !== undefined && data.capacity_l < trip.capacity_l ) ||
            ( data.capacity_g !== undefined && data.capacity_g < trip.capacity_g ) );
}

// Comprobar si se modifican los municipios del viaje
function hasRouteChanges(data: UpdateTripData): boolean {

    return ( data.origin_id !== undefined || data.destination_id !== undefined );
}


// ---------------------- ACTUALIZAR VIAJE -------------------- //

// Editar/actualizar un viaje 
async function updateTrip(tripId: number, body: UpdateTripBody, userId: number): Promise<UpdateTripResult> {

    //Iniciamos transacción
    const result = await connection.transaction(async (transaction): Promise<UpdateTripResult> => {

        const trip = await getEditableTrip(tripId, userId, transaction); //Recuperar y bloquear el viaje (comprobando los permisos)
        const data = prepareTripUpdate(trip, body); //Preparar solo los campos que realmente han cambiado
        const warnings: UpdateTripWarning[] = []; //Array para guardar los posibles avisos generados durante la edición

        // ---------------------- SIN CAMBIOS -------------------- //

        // Si no se ha modificado nada, devolver el viaje sin realizar ninguna actualización en bd
        if(Object.keys(data).length === 0){
            return {data: trip, warnings};
        }

        // ---------------------- CLASIFICACIÓN DE CAMBIOS -------------------- //

        const essentialChanges = hasEssentialChanges(data); // Comprobar si se modifican las condiciones esenciales del viaje (las fechas/hora o los puntos del viaje)
        const priceChanges = hasPriceChanges(data); // Comprobar si se modifican las tarifas
        const capacityReduction = hasCapacityReduction(trip, data); // Comprobar si se reduce la capacidad de peso o volumen
        const routeChanges = hasRouteChanges(data); // Comprobar si se modifican los municipios

        // ---------------------- MODIFICACIÓN DE MUNICIPIOS Y TARIFAS -------------------- //

        //Comprobar si se modifican municipios y tarifas que se tienen que quedar bloqueados desde la primera solicitud de reserva
        if(routeChanges || priceChanges){

            const hasBookings = await hasBookingsByTripId(tripId, transaction); // Comprobar si el viaje ha recibido alguna solicitud

            if (hasBookings) {
                
                // Impedir modificar los municipios del viaje
                if (routeChanges) {
                    throw new HttpError( 409, "No se pueden modificar los municipios de un viaje que ya tiene solicitudes de reserva. Debes cancelar el viaje y publicar uno nuevo" );
                }
    
                // Impedir modificar las tarifas del viaje
                if (priceChanges) {
                    throw new HttpError( 409, "No se pueden modificar las tarifas de un viaje que ya tiene solicitudes de reserva" );
                }

            }

        }

        // ---------------------- MODIFICACIÓN DE CONDICIONES ESENCIALES -------------------- //

        //Impedir modificar las condiciones esenciales si existen reservas confirmadas
        if(essentialChanges){

            const hasConfirmedBookings = await hasConfirmedBookingsByTripId(tripId, transaction);

            if(hasConfirmedBookings){
                throw new HttpError(409, "No se pueden modificar las condiciones esenciales de un viaje con reservas confirmadas");
            }
        }

        // ---------------------- REDUCCIÓN DE CAPACIDAD -------------------- //

        if(capacityReduction){

            //Recuperar el volumen y peso comprometidos por las reservas
            const committedCapacity = await getCommittedCapacityByTripId(tripId,transaction);

            //Obtener las capacidades resultantes de la edición
            const newCapacityL = data.capacity_l ?? trip.capacity_l;
            const newCapacityG = data.capacity_g ?? trip.capacity_g;

            //Impedir reducir el volumen por debajo de lo comprometido
            if(newCapacityL < committedCapacity.volume_l){
                throw new HttpError(409, "La capacidad en litros no puede ser inferior al volumen comprometido");
            }

            //Impedir reducir el peso por debajo de lo comprometido
            if(newCapacityG < committedCapacity.weight_g){
                throw new HttpError(409, "La capacidad en gramos no puede ser inferior al peso comprometido");
            }

            // ---------------------- AVISOS DE CAPACIDAD -------------------- //

            //Consultar las pendientes solo si no van a ser rechazadas por una modificación de las condiciones esenciales
            if(!essentialChanges){

                //Calcular la nueva capacidad disponible
                const availableVolume = newCapacityL - committedCapacity.volume_l;
                const availableWeight = newCapacityG - committedCapacity.weight_g;

                //Recuperar las solicitudes pendientes del viaje
                const pendingBookings = await getPendingBookingsByTripId(tripId, transaction);

                //Identificar las solicitudes que superan la nueva capacidad disponible
                const affectedBookingIds = pendingBookings
                                                .filter(booking =>
                                                    booking.volume_l > availableVolume ||
                                                    booking.weight_g > availableWeight
                                                )
                                                .map(booking => booking.id);
                
                //Generar un aviso si hay solicitudes afectadas
                if(affectedBookingIds.length > 0){

                    warnings.push({
                        code: "PENDING_BOOKINGS_WITH_INSUFFICIENT_CAPACITY",
                        message: "Hay solicitudes pendientes que superan la capacidad disponible",
                        booking_ids: affectedBookingIds
                    });
                }
                
            }
        }

        // ---------------------- CONFIRMACIÓN DEL RECHAZO DE SOLICITUDES -------------------- //

        if (essentialChanges) {
        
            const pendingBookings = await getPendingBookingsByTripId(tripId, transaction);  // Recuperar las solicitudes pendientes del viaje
            const pendingBookingIds = pendingBookings.map(booking => booking.id); // Obtener los ids de las solicitudes que serían rechazadas
            const acceptedBookingIds = new Set( body.confirm_pending_rejection_ids ?? [] ); // Recuperar los ids cuyo rechazo ha aceptado el transportista
        
            // Comprobar si existe alguna solicitud pendiente cuyo rechazo todavía no ha aceptado el transportista
            const requiresConfirmation = pendingBookingIds.some( id => !acceptedBookingIds.has(id));
        
            // Solicitar confirmación antes de realizar cualquier modificación
            if (requiresConfirmation) {
            
                return {
                    requires_confirmation: true,
                    code: "PENDING_BOOKINGS_WILL_BE_REJECTED",
                    error: "Si modificas las condiciones del viaje, se rechazarán sus solicitudes pendientes. Debes confirmar la operación",
                    booking_ids: pendingBookingIds
                };
            }
        
            // Rechazar las solicitudes pendientes una vez confirmada la operación
            if (pendingBookingIds.length > 0) {
            
                await rejectBookingsByTripId( tripId, ["pending"], transaction );
            }
        }

        // ---------------------- ACTUALIZAR VIAJE -------------------- //

        const updateTrip = await updateTripInRepository(trip, data, transaction); //Guardar los cambios utilizando la misma transacción

        // ---------------------- RESULTADO DE LA TRANSACCIÓN -------------------- //

        return {data: updateTrip, warnings}; //devolver el viaje actualizado y los posibles avisos

    });

    return result; //Devolver resultado una vez finalizada correctamente la transacción
}


// ---------------------- GESTIÓN DEL ESTADO DE LOS VIAJES -------------------- //

//Recuperar y bloquear un viaje comprobando que pertenece al transportista
async function getOwnedTripForUpdate(tripId: number, carrierId: number, transaction: Transaction) {
    
    const trip = await findTripByIdForUpdate(tripId, transaction); //Recuperar el viaje y bloquear su fila durante la transacción

    if(!trip){
        throw new HttpError(404, "El viaje no existe");
    }

    if(trip.carrier_id !== carrierId){
        throw new HttpError(403, "Solo puedes gestionar tus propios viajes");
    }

    return trip;
}

// ---------------------- CANCELACIÓN DE VIAJES -------------------- //

// Cancelar un viaje del transportista autenticado y verificado
async function cancelTrip( tripId: number, carrierId: number, cancelDescription: string){

    // Comprobar que el motivo de cancelación es un texto
    if(typeof cancelDescription !== "string"){
        throw new HttpError( 400, "El motivo de la cancelación debe ser un texto");
    }

    const description = cancelDescription.trim(); // Normalizar el motivo de cancelación

    if(description.length === 0){
        throw new HttpError( 400, "Debes introducir un motivo de la cancelación");
    }

    // Iniciar transacción para cancelar el viaje y rechazar sus reservas
    const result = await connection.transaction(async (transaction) => {

        const trip = await getOwnedTripForUpdate( tripId, carrierId,transaction );

        if(trip.status !== "published"){
            throw new HttpError( 409, "Solo se pueden cancelar viajes publicados");
        }

        await rejectBookingsByTripId(tripId, ["pending", "confirmed"], transaction ); // Rechazar las reservas pendientes y confirmadas del viaje
        const cancelledTrip = await updateTripStatus( trip, "cancelled", transaction, description); // Actualizar conjuntamente el estado y el motivo de cancelación

        return cancelledTrip;
    });

    return result; // Devolver el viaje una vez finalizada correctamente la transacción
}


// ---------------------- INICIO DE VIAJES -------------------- //

// Iniciar un viaje del transportista (autenticado y verificado)
async function startTrip(tripId: number, carrierId: number){

    // Iniciar una transacción para actualizar el viaje y sus reservas
    const result = await connection.transaction(async (transaction) => {

        const trip = await getOwnedTripForUpdate(tripId, carrierId, transaction); // Recuperar y bloquear el viaje (comprobando que pertene al transportista)

        if(trip.status !== "published"){
            throw new HttpError(409, "Solo se pueden iniciar viajes publicados");
        }

        await startTripBookings(tripId,transaction); // Rechazar las reservas pendientes y pasar las confirmadas a en tránsito
        const startedTrip = await updateTripStatus(trip, "in_transit", transaction); // Actualizar el estado del viaje

        return startedTrip;
    });

    return result;
}


// ---------------------- FINALIZACIÓN DE VIAJES -------------------- //

// Finalizar un viaje del transportista (autenticado y verificado)
async function completeTrip(tripId: number, carrierId: number){

    const result = await connection.transaction( async (transaction) =>{

        const trip = await getOwnedTripForUpdate(tripId,carrierId,transaction); //Recuperar y bloquear el viaje (comprobando que pertenece al transportista)

        if (trip.status !== "in_transit"){
            throw new HttpError(409, "Solo se pueden finalizar viajes en tránsito");
        }

        await completeTripBookings(tripId, transaction); // Pasar las reservas en tránsito a entregadas
        const completedTrip = await updateTripStatus(trip,"completed",transaction); // Actualizar el estado del viaje

        return completedTrip;

    });

    return result;
}


export{
    publishTrip,
    getMyTrips,
    updateTrip,
    cancelTrip,
    startTrip,
    completeTrip
}
