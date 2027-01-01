import type { Request, RequestHandler } from "express";
import type {
    CreateTripBody,
    MyTripsFilters,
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



// ---------------------- FUNCIONES AUXILIARES -------------------- //

// Obtener y comprobar el id del usuario autenticado
function getAuthenticatedUserId(req: Request): number {

    const userId = req.user?.id;

    if (typeof userId !== "number" || !Number.isInteger(userId) || userId <= 0) {
        throw new HttpError(401, "No autorizado");
    }

    return userId;
}


// ---------------------- PUBLICAR VIAJE -------------------- //

const publishTripController: RequestHandler = async (req, res) => {

    const carrierId = getAuthenticatedUserId(req); // Obtener y comprobar el id del usuario autenticado
    const body = matchedData<CreateTripBody>(req, { locations: ["body"] }); // Obtener los datos previamente validados
    const trip = await publishTrip(body, carrierId); // Publicar el viaje mediante el servicio

    res.status(201).json({ data: trip });// Devolver el viaje creado
};


// ---------------------- CONSULTAR MIS VIAJES -------------------- //

//Consultar los viajes del transportista 
const getMyTripsController: RequestHandler = async (req, res) => {

    const carrierId = getAuthenticatedUserId(req); // Obtener y comprobar el id del usuario autenticado

    const filters = matchedData<Partial<MyTripsFilters>>(req, { locations: ["query"] }); // Recuperar los filtros validados y convertidos

    const result = await getMyTrips(carrierId, filters);
    res.status(200).json(result);

}


// ---------------------- EDITAR VIAJE -------------------- //

//Editar un viaje del transportista 
const updateTripController: RequestHandler = async (req, res) => {

    const carrierId = getAuthenticatedUserId(req); // Obtener y comprobar el id del usuario autenticado

    const tripId = Number(req.params.id); // Obtener el id del viaje (previamente validado)
    const body = matchedData<UpdateTripBody>(req, {locations: ["body"]}); // Recuperar solo los campos del body (previamente validados)
    const result = await updateTrip(tripId, body, carrierId); // Actualizar el viaje (mediante el servicio)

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

    const carrierId = getAuthenticatedUserId(req); // Obtener y comprobar el id del usuario autenticado

    const tripId = Number(req.params.id); // Obtener el id del viaje (previamente validado)
    const trip = await startTrip(tripId, carrierId); // Iniciar el viaje mediante el servicio

    res.status(200).json({data: trip});
}

// ---------------------- FINALIZACIÓN DE VIAJES -------------------- //

//Finalizar un viaje del transportista
const completeTripController: RequestHandler = async (req, res) => {

    const carrierId = getAuthenticatedUserId(req); // Obtener y comprobar el id del usuario autenticado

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