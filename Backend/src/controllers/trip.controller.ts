import type { Request, RequestHandler } from "express";
import type {
    CreateTripBody,
    MyTripsFilters,
    MyTripsQuery,
    UpdateTripBody,
    CancelTripBody
} from "../types/trip.types.ts";

import {
    publishTrip,
    getMyTrips,
    updateTrip,
    cancelTrip,
    startTrip,
    completeTrip
} from "../services/trip.service.ts";
import { HttpError } from "../utils/HttpError.ts";
import { matchedData } from "express-validator";




// ---------------------- PUBLICAR VIAJE -------------------- //

const publishTripController: RequestHandler = async (req, res) => {

    const userId = req.user?.id; // Obtener el identificador del usuario autenticado

    // Comprobar que existe un identificador de usuario válido
    if ( typeof userId !== "number" || !Number.isInteger(userId) || userId <= 0 ) {
        throw new HttpError(401, "No autorizado");
    }

    const body: CreateTripBody = req.body; // Obtener los datos previamente validados
    const trip = await publishTrip(body, userId); // Publicar el viaje mediante el servicio

    // Devolver el viaje creado
    res.status(201).json({ data: trip });
};


// ---------------------- CONSULTAR MIS VIAJES -------------------- //

//Consultar los viajes del transportista 
const getMyTripsController: RequestHandler = async (req, res) => {

    const userId = req.user?.id; // Obtener el identificador del usuario autenticado

    // Comprobar que existe un identificador de usuario válido
    if ( typeof userId !== "number" || !Number.isInteger(userId) || userId <= 0 ) {
        throw new HttpError(401, "No autorizado");
    }

    const query = matchedData<MyTripsQuery>(req, { locations: ["query"]}); // Recuperar únicamente los parámetros de consulta validados
    const filters: Partial<MyTripsFilters> = {}; // Preparar los filtros que necesita el servicio

    // Incorporar los filtros recibidos y convertir sus tipos
    if(query.status !== undefined){
        filters.status = query.status;
    }

    if (query.origin_id !== undefined) {
        filters.origin_id = Number(query.origin_id);
    }

    if (query.destination_id !== undefined) {
        filters.destination_id = Number(query.destination_id);
    }

    if (query.departure_from !== undefined) {
        filters.departure_from = new Date(query.departure_from);
    }

    if (query.departure_to !== undefined) {
        filters.departure_to = new Date(query.departure_to);
    }

    if (query.upcoming !== undefined) {
        filters.upcoming = query.upcoming === "true";
    }

    if (query.page !== undefined) {
        filters.page = Number(query.page);
    }

    if (query.limit !== undefined) {
        filters.limit = Number(query.limit);
    }

    if (query.sort_by !== undefined) {
        filters.sort_by = query.sort_by;
    }

    if (query.sort_order !== undefined) {
        filters.sort_order = query.sort_order;
    }

    const result = await getMyTrips(userId, filters);
    res.status(200).json(result);

}


// ---------------------- EDITAR VIAJE -------------------- //

//Editar un viaje del transportista 
const updateTripController: RequestHandler = async (req, res) => {

    const userId = req.user?.id; //Obtener el id del usuario autenticado

    //Comprobar que existe un id de usuario 
    if(typeof userId !== "number" || !Number.isInteger(userId) || userId <= 0){
        throw new HttpError(401, "No autorizado");
    }

    const tripId = Number(req.params.id); // Obtener el id del viaje (previamente validado)
    const body = matchedData<UpdateTripBody>(req, {locations: ["body"]}); // Recuperar solo los campos del body (previamente validados)
    const result = await updateTrip(tripId, body, userId); // Actualizar el viaje (mediante el servicio)

    // Comprobar si la edición requiere confirmar el rechazo de solicitudes
    if ("requires_confirmation" in result) {
    
        res.status(409).json(result);
    
        return;
    }

    res.status(200).json(result); //Devolver el viaje actualizado y los posibles avisos

}


// ---------------------- CANCELAR VIAJE -------------------- //

// Cancelar un viaje del transportista
const cancelTripController: RequestHandler = async (req, res) => {

    const carrierId = req.user?.id; // Obtener el id del transportista autenticado

    // Comprobar que existe un identificador de usuario válido
    if(typeof carrierId !== "number" || !Number.isInteger(carrierId) || carrierId <= 0){
        throw new HttpError(401, "No autorizado");
    }

    const tripId = Number(req.params.id); // Obtener el id del viaje previamente validado
    const body = matchedData<CancelTripBody>(req, { locations: ["body"] }); // Recuperar los datos validados del body
    const trip = await cancelTrip( tripId,  carrierId,  body.cancel_description); // Cancelar el viaje indicando el motivo

    res.status(200).json({ data: trip }); // Devolver el viaje cancelado
}


// ---------------------- INICIO DE VIAJES -------------------- //

//Iniciar un viaje del transportista
const startTripController: RequestHandler = async (req, res) => {

    const carrierId = req.user?.id; // Obtener el id del usuario autenticado

    //Comprobar que existe un identrificador de usuario válido
    if( typeof carrierId !== "number" || !Number.isInteger(carrierId) || carrierId <= 0){
        throw new HttpError(401,"No autorizado");
    }

    const tripId = Number(req.params.id); // Obtener el id del viaje (previamente validado)
    const trip = await startTrip(tripId, carrierId); // Iniciar el viaje mediante el servicio

    res.status(200).json({data: trip});
}

// ---------------------- FINALIZACIÓN DE VIAJES -------------------- //

//Finalizar un viaje del transportista
const completeTripController: RequestHandler = async (req, res) => {

    const carrierId = req.user?.id; // Obtener el id del usuario autenticado

    //Comprobar que existe un identificador autenticado y verificado
    if(typeof carrierId !== "number" || !Number.isInteger(carrierId) || carrierId <= 0){
        throw new HttpError(401, "No autorizado");
    }

    const tripId = Number(req.params.id); // Obtener el id del viaje (previamente validado)
    const trip = await completeTrip(tripId, carrierId); //Finalizar el viaje mediante el servicio

    res.status(200).json({data: trip}); // devolver el viaje actualizado
}



export {
    publishTripController,
    getMyTripsController,
    updateTripController,
    cancelTripController,
    startTripController,
    completeTripController
};