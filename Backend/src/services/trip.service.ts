import {
    createTrip,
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
    UpdateTripResult,
    UpdateTripConfirmation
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

// Publicar un viaje del transportista autenticado y verificado
async function publishTrip(body: CreateTripBody, carrierId: number, transaction?: Transaction) {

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
async function getMyTrips(carrierId: number, filters: Partial<MyTripsFilters> = {}) {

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
    const { rows, count } = await findMyTrips(carrierId, queryFilters);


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

//Recuperar y bloquear un viaje comprobando que pertenece al transportista
async function getOwnedTripForUpdate(tripId: number, carrierId: number, transaction: Transaction, ownershipErrorMessage = "Solo puedes gestionar tus propios viajes") {
    
    const trip = await findTripByIdForUpdate(tripId, transaction); //Recuperar el viaje y bloquear su fila durante la transacción

    if(!trip){
        throw new HttpError(404, "El viaje no existe");
    }

    if(trip.carrier_id !== carrierId){
        throw new HttpError(403, ownershipErrorMessage);
    }

    return trip;
}


// ---------------------- EDICIÓN DE VIAJES -------------------- //

// Recuperar y comprobar que el viaje puede editarse
async function getEditableTrip(tripId: number, carrierId: number, transaction: Transaction) {

    const trip = await getOwnedTripForUpdate(tripId, carrierId, transaction, "Solo puedes editar tus propios viajes");

    if (trip.status !== "published") {
        throw new HttpError(409, "Solo se pueden editar viajes publicados");
    }

    if (trip.departure_at.getTime() <= Date.now()) {
        throw new HttpError(409, "No se puede editar un viaje cuya fecha de salida ya ha llegado");
    }

    return trip;
}


// Preparar solo los campos que realmente se han modificado
function prepareTripUpdate(trip: Trip, body: UpdateTripBody): UpdateTripData {

    const data: UpdateTripData = {};

    // ---------------------- CAMPOS NUMÉRICOS -------------------- //

    const numericFields = [
        "origin_id",
        "destination_id",
        "capacity_l",
        "capacity_g",
        "price_per_m3_cents",
        "min_price_cents"
    ] as const; // as const permite que TypeScript reconozca que numericField solo puede contener uno de los nombres concretos incluidos en el array

    for (const field of numericFields) {

        const value = body[field];

        if (value !== undefined && value !== trip[field]) {
            data[field] = value;
        }
    }

    // Comprobar los municipios resultantes de la edición
    const originId = data.origin_id ?? trip.origin_id;
    const destinationId = data.destination_id ?? trip.destination_id;

    if (originId === destinationId) {
        throw new HttpError(400, "El origen y el destino deben ser diferentes");
    }

    // ---------------------- PUNTOS DE RECOGIDA Y ENTREGA -------------------- //

    const textFields = [
        "pickup_point",
        "delivery_point"
    ] as const;  // as const permite que TypeScript reconozca que textField solo puede contener uno de los nombres concretos incluidos en el array

    for (const field of textFields) {

        const value = body[field];

        if (value !== undefined) {

            const normalizedValue = value.trim();

            if (normalizedValue !== trip[field]) {
                data[field] = normalizedValue;
            }
        }
    }

    // ---------------------- FECHAS -------------------- //

    // Utilizar las nuevas fechas o conservar las existentes
    const departureAt = body.departure_at !== undefined
        ? new Date(body.departure_at)
        : trip.departure_at;

    const arrivalAt = body.arrival_at !== undefined
        ? new Date(body.arrival_at)
        : trip.arrival_at;

    checkTripDates(departureAt, arrivalAt);

    // Incorporar únicamente las fechas modificadas
    if (departureAt.getTime() !== trip.departure_at.getTime()) {
        data.departure_at = departureAt;
    }

    if (arrivalAt.getTime() !== trip.arrival_at.getTime()) {
        data.arrival_at = arrivalAt;
    }

    return data;
}


// ---------------------- CLASIFICACIÓN DE CAMBIOS -------------------- //

// Clasificar los cambios realizados durante la edición
function classifyTripChanges(trip: Trip, data: UpdateTripData) {

    return {

        essentialChanges:
            data.pickup_point !== undefined ||
            data.delivery_point !== undefined ||
            data.departure_at !== undefined ||
            data.arrival_at !== undefined,

        priceChanges:
            data.price_per_m3_cents !== undefined ||
            data.min_price_cents !== undefined,

        capacityReduction:
            (data.capacity_l !== undefined && data.capacity_l < trip.capacity_l) ||
            (data.capacity_g !== undefined && data.capacity_g < trip.capacity_g),

        routeChanges:
            data.origin_id !== undefined ||
            data.destination_id !== undefined
    };
}

type TripChanges = ReturnType<typeof classifyTripChanges>; // obtiene automáticamente el tipo que devuelve la función


// ---------------------- RESTRICCIONES DE EDICIÓN -------------------- //

// Comprobar las restricciones de edición según las reservas del viaje
async function checkTripBookingRestrictions( tripId: number, changes: TripChanges, transaction: Transaction) {

    // Impedir modificar municipios o tarifas si existen reservas
    if ((changes.routeChanges || changes.priceChanges) &&  await hasBookingsByTripId(tripId, transaction)) {

        if (changes.routeChanges) {
            throw new HttpError(409, "No se pueden modificar los municipios de un viaje que ya tiene solicitudes de reserva. Debes cancelar el viaje y publicar uno nuevo");
        }

        throw new HttpError(409, "No se pueden modificar las tarifas de un viaje que ya tiene solicitudes de reserva");
    }

    // Impedir modificar condiciones esenciales con reservas confirmadas
    if ( changes.essentialChanges && await hasConfirmedBookingsByTripId(tripId, transaction)) {
        throw new HttpError(409, "No se pueden modificar las condiciones esenciales de un viaje con reservas confirmadas");
    }
}

// ---------------------- REDUCCIÓN DE CAPACIDAD -------------------- //

// Comprobar la capacidad comprometida y generar posibles avisos
async function checkTripCapacity( trip: Trip, data: UpdateTripData,  changes: TripChanges, transaction: Transaction): Promise<UpdateTripWarning[]> {

    // No realizar consultas si no se reduce la capacidad
    if (!changes.capacityReduction) {
        return [];
    }

    const committedCapacity = await getCommittedCapacityByTripId(trip.id, transaction);

    // Obtener las capacidades resultantes de la edición
    const newCapacityL = data.capacity_l ?? trip.capacity_l;
    const newCapacityG = data.capacity_g ?? trip.capacity_g;

    if (newCapacityL < committedCapacity.volume_l) {
        throw new HttpError(409, "La capacidad en litros no puede ser inferior al volumen comprometido");
    }

    if (newCapacityG < committedCapacity.weight_g) {
        throw new HttpError(409, "La capacidad en gramos no puede ser inferior al peso comprometido");
    }

    // No generar avisos si las solicitudes pendientes van a ser rechazadas
    if (changes.essentialChanges) {
        return [];
    }

    // Calcular la nueva capacidad disponible
    const availableVolume = newCapacityL - committedCapacity.volume_l;
    const availableWeight = newCapacityG - committedCapacity.weight_g;

    const pendingBookings = await getPendingBookingsByTripId(trip.id, transaction);

    // Identificar las solicitudes que superan la capacidad disponible
    const affectedBookingIds = pendingBookings
        .filter(booking =>
            booking.volume_l > availableVolume ||
            booking.weight_g > availableWeight
        )
        .map(booking => booking.id);

    // No generar avisos si no existen solicitudes afectadas
    if (affectedBookingIds.length === 0) {
        return [];
    }

    return [{
        code: "PENDING_BOOKINGS_WITH_INSUFFICIENT_CAPACITY",
        message: "Hay solicitudes pendientes que superan la capacidad disponible",
        booking_ids: affectedBookingIds
    }];
}


// ---------------------- CONFIRMACIÓN DE RECHAZOS -------------------- //

// Gestionar la confirmación del rechazo de solicitudes pendientes
async function handlePendingBookingRejections( tripId: number, confirmedBookingIds: number[] | undefined, transaction: Transaction): Promise<UpdateTripConfirmation | undefined> {

    const pendingBookings = await getPendingBookingsByTripId(tripId, transaction);
    const pendingBookingIds = pendingBookings.map(booking => booking.id);

    // No hay solicitudes pendientes que rechazar
    if (pendingBookingIds.length === 0) {
        return;
    }

    const acceptedBookingIds = new Set(confirmedBookingIds ?? []);

    // Comprobar si falta confirmar el rechazo de alguna solicitud
    const requiresConfirmation = pendingBookingIds.some( id => !acceptedBookingIds.has(id));

    if (requiresConfirmation) {

        return {
            requires_confirmation: true,
            code: "PENDING_BOOKINGS_WILL_BE_REJECTED",
            error: "Si modificas las condiciones del viaje, se rechazarán sus solicitudes pendientes. Debes confirmar la operación",
            booking_ids: pendingBookingIds
        };
    }

    await rejectBookingsByTripId(tripId, ["pending"], transaction); // Rechazar las solicitudes una vez confirmada la operación
}


// ---------------------- ACTUALIZAR VIAJE -------------------- //

// Editar/actualizar un viaje 
async function updateTrip(tripId: number, body: UpdateTripBody, carrierId: number): Promise<UpdateTripResult> {

    // Iniciar transacción
    const result = await connection.transaction(async (transaction): Promise<UpdateTripResult> => {

        const trip = await getEditableTrip(tripId, carrierId, transaction); //Recuperar y bloquear el viaje (comprobando los permisos)
        const data = prepareTripUpdate(trip, body); //Preparar solo los campos que realmente han cambiado

        // ---------------------- SIN CAMBIOS -------------------- //

        // Si no se ha modificado nada, devolver el viaje sin realizar ninguna actualización en bd
        if (Object.keys(data).length === 0) {
            return { data: trip, warnings: [] };
        }

        // ---------------------- CLASIFICACIÓN DE CAMBIOS -------------------- //

       const changes = classifyTripChanges(trip, data);


       // ---------------------- REGLAS DE NEGOCIO -------------------- //

        // Comprobar las restricciones relacionadas con las reservas
        await checkTripBookingRestrictions(tripId, changes, transaction);

        // Comprobar la capacidad y generar posibles avisos
        const warnings = await checkTripCapacity(trip, data, changes, transaction);

        // Gestionar el rechazo de solicitudes por cambios esenciales
        if (changes.essentialChanges) {

            const confirmation = await handlePendingBookingRejections(
                tripId,
                body.confirm_pending_rejection_ids,
                transaction
            );

            if (confirmation !== undefined) {
                return confirmation;
            }
        }

        // ---------------------- ACTUALIZAR VIAJE -------------------- //

        const updatedTrip = await updateTripInRepository(trip, data, transaction); //Guardar los cambios utilizando la misma transacción

        // ---------------------- RESULTADO DE LA TRANSACCIÓN -------------------- //

        return {data: updatedTrip, warnings}; //devolver el viaje actualizado y los posibles avisos

    });

    return result; //Devolver resultado una vez finalizada correctamente la transacción
}


// ---------------------- GESTIÓN DEL ESTADO DE LOS VIAJES -------------------- //

// Definir las transiciones permitidas y sus datos específicos
type TripTransition =
    | { status: "cancelled"; cancelDescription: string }
    | { status: "in_transit" | "completed" };


// Configuración de las transiciones de estado de los viajes
const tripTransitions = {

    cancelled: {
        requiredStatus: "published",
        errorMessage: "Solo se pueden cancelar viajes publicados",
        updateBookings: (tripId: number, transaction: Transaction) =>
            rejectBookingsByTripId(tripId, ["pending", "confirmed"], transaction)
    },

    in_transit: {
        requiredStatus: "published",
        errorMessage: "Solo se pueden iniciar viajes publicados",
        updateBookings: (tripId: number, transaction: Transaction) =>
            startTripBookings(tripId, transaction)
    },

    completed: {
        requiredStatus: "in_transit",
        errorMessage: "Solo se pueden finalizar viajes en tránsito",
        updateBookings: (tripId: number, transaction: Transaction) =>
            completeTripBookings(tripId, transaction)
    }

} as const; // as const permite conservar los valores literales y evita modificar accidentalmente la configuración desde TypeScript



// Gestionar una transición de estado del viaje y sus reservas
async function transitionTripStatus(tripId: number, carrierId: number, transition: TripTransition) {

    const config = tripTransitions[transition.status]; // Recuperar la configuración de la transición solicitada

    // Actualizar el viaje y sus reservas dentro de una misma transacción
    return await connection.transaction(async (transaction) => {

        const trip = await getOwnedTripForUpdate(tripId, carrierId, transaction);

        // Comprobar que el estado actual permite realizar la transición
        if (trip.status !== config.requiredStatus) {
            throw new HttpError(409, config.errorMessage);
        }

        await config.updateBookings(tripId, transaction); // Actualizar las reservas según la transición solicitada

        // Guardar también el motivo cuando se cancela el viaje
        if (transition.status === "cancelled") {
            return await updateTripStatus( trip, transition.status, transaction, transition.cancelDescription);
        }

        return await updateTripStatus(trip, transition.status, transaction); // Actualizar el estado del viaje
    });
}


// ---------------------- CANCELACIÓN DE VIAJES -------------------- //

// Cancelar un viaje del transportista autenticado y verificado
async function cancelTrip(tripId: number, carrierId: number, cancelDescription: string) {

    // Comprobar que el motivo de cancelación es un texto
    if (typeof cancelDescription !== "string") {
        throw new HttpError(400, "El motivo de la cancelación debe ser un texto");
    }

    // Normalizar el motivo de cancelación
    const description = cancelDescription.trim();

    if (description.length === 0) {
        throw new HttpError(400, "Debes introducir un motivo de la cancelación");
    }

    return await transitionTripStatus(tripId, carrierId, { status: "cancelled", cancelDescription: description });
}


// ---------------------- INICIO DE VIAJES -------------------- //

// Iniciar un viaje del transportista (autenticado y verificado)
async function startTrip(tripId: number, carrierId: number) {

    return await transitionTripStatus(tripId, carrierId, {
        status: "in_transit"
    });
}


// ---------------------- FINALIZACIÓN DE VIAJES -------------------- //

// Finalizar un viaje del transportista (autenticado y verificado)
async function completeTrip(tripId: number, carrierId: number) {

    return await transitionTripStatus(tripId, carrierId, { status: "completed" });
}



export{
    publishTrip,
    getMyTrips,
    updateTrip,
    cancelTrip,
    startTrip,
    completeTrip
}
