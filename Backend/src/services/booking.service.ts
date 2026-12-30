import {Op, Transaction} from "sequelize";
import connection from  "../config/db.ts";

import Booking from "../models/booking.model.ts";
import Trip from "../models/trip.model.ts";

import bookingRepository from "../repositories/booking.repository.ts";
import type { BookingStatus } from "../models/booking.model.ts";
import { HttpError } from "../utils/HttpError.ts";
import type { UserRole, CreateBookingData, UpdateBookingData, CancelBookingData, BookingCapacity, PendingBooking } from "../types/booking.types.ts";

//Estados de las reservas que consumen capacidad
const CAPACITY_STATUSES: BookingStatus[] = [
    "confirmed",
    "in_transit",
    "delivered"
];

//--------------------------------------
//Obtiene todas las reservas
//cliente: sus reservas
//transportista: reservas de sus viajes
//admin: todas
//--------------------------------------
const getAll = async(userId: number, role: UserRole) => {
    if (role === "admin"){
        return bookingRepository.findAll();
    }

    if (role === "client"){
        return bookingRepository.findAll({client_id: userId});
    }

    //viajes del transportista
    const trips = await Trip.findAll({where:{carrier_id:userId}, attributes: ["id"]});
    const tripIds = trips.map(trip => trip.id);
    if (tripIds.length === 0) {return [];}
    return bookingRepository.findAll({trip_id: {[Op.in]: tripIds}})
};

//-----------------------------------------
//Obtiene el detalle de la reserva
//cliente: sus reservas
//transportista: reservas de sus viajes
//administrador: cualquiera
//-----------------------------------------
const getById = async(bookingId:number, userId:number, role: UserRole) =>{
    const booking = await bookingRepository.findById(bookingId);

    if (!booking) {
        throw new HttpError(404, "Reserva no encontrada");
    }

    if (role === "admin"){
        return booking;
    }

    if (role === "client" && booking.client_id === userId) {
        return booking;
    }

    if (role === "carrier") {
        const trip = await Trip.findByPk(booking.trip_id);

        if (trip && trip.carrier_id === userId){
            return booking;
        }
    }

    throw new HttpError(403, "No tiene permiso para consultar esta reserva");
}
//--------------------FUNCIONES AUXILIARES----------
// Validar los datos de una reserva
function validateBookingData(data: CreateBookingData | UpdateBookingData) {
    if (typeof data.cargo_description !== "string" || !data.cargo_description.trim()) {
        throw new HttpError(400, "Debes introducir una descripción");
    }
    if (!Number.isInteger(data.volume_l) || data.volume_l <= 0) {
        throw new HttpError(400, "El volumen debe ser un valor positivo");
    }
    if (!Number.isInteger(data.weight_g) || data.weight_g <= 0) {
        throw new HttpError(400, "El peso debe ser un valor positivo");
    }
}

// Comprobar que el viaje existe, está publicado y todavía no ha salido
function validateTripAvailability(trip: Trip|null): asserts trip is Trip {
    if (!trip) {
        throw new HttpError(404, "Viaje no encontrado");
    }
    if (trip.status !== "published") {
        throw new HttpError(409, "El viaje no está disponible");
    }
    if (new Date(trip.departure_at).getTime() <= Date.now()) {
        throw new HttpError(409, "El viaje ya ha salido");
    }
}

// Calcular el precio de una reserva
function calculateBookingPrice(volume_l: number, trip: Trip): number {
    const basePrice = Math.ceil(volume_l * trip.price_per_m3_cents / 1000);
    const totalPrice = Math.max(trip.min_price_cents, basePrice);

    return totalPrice;
}

//-------------------------------------------------------------------------------------
//CREA UNA RESERVA
//Comprueba que el viaje existe, está publicado y todavía no ha llegado su fecha de salida
//Calcula el precio en el servidor y crea la reserva como "pending"
//-------------------------------------------------------------------------------------
const create = async(userId:number, data:CreateBookingData)=>{
    return connection.transaction(async (transaction) =>{
        if (!Number.isInteger(data.trip_id) || data.trip_id <= 0) {
            throw new HttpError(400, "Identificador de viaje no válido");
}
        const trip = await Trip.findByPk(data.trip_id, {transaction, lock:transaction.LOCK.UPDATE});
        
        //Validación de que el viaje existe, está publicado y todavía no ha salido
        validateTripAvailability(trip);

        //Validación de los datos introducidos
        validateBookingData(data);

        //Precio en centimos
        const totalPrice = calculateBookingPrice(data.volume_l, trip);

        //Crear reserva
        return bookingRepository.create({
            trip_id: data.trip_id,
            client_id: userId,
            cargo_description: data.cargo_description.trim(),
            volume_l: data.volume_l,
            weight_g: data.weight_g,
            total_price_cents: totalPrice,
            status: "pending",
            cancel_description: null
        }, transaction);
    });

};

//--------------------------------------------------
//MODIFICA UNA RESERVA PENDIENTE
//cliente: puede modificar la descripción, el volumen y el peso
//El precio se vuelve a calcular en el servidor
//---------------------------------------------------
const update = async(bookingId:number, userId:number, data:UpdateBookingData) => {
    return connection.transaction(async (transaction) =>{

        // Consultar la reserva para obtener el viaje
        const booking = await Booking.findByPk(bookingId, {transaction});

        if (!booking) {
            throw new HttpError(404, "Reserva no encontrada");
        }

        // Bloquear el viaje durante la operación
        const trip = await Trip.findByPk(booking.trip_id, {transaction, lock: transaction.LOCK.UPDATE});

        if (!trip) {
            throw new HttpError(404, "Viaje no encontrado");
        }

        // Volver a consultar la reserva después de obtener el bloqueo
        const currentBooking = await Booking.findByPk(bookingId, {transaction});

        if (!currentBooking) {
            throw new HttpError(404, "Reserva no encontrada");
        }

        // Comprobar que la reserva pertenece al cliente
        if (currentBooking.client_id !== userId){
            throw new HttpError(403, "No tienes permiso para modificar esta reserva");
        }

        // Comprobar que sigue pendiente
        if (currentBooking.status !== "pending"){
            throw new HttpError(409, "Sólo se pueden modificar reservas pendientes");
        }

        // Validar que el viaje está disponible
        validateTripAvailability(trip);

        // Validar los datos introducidos
        validateBookingData(data);

        // Calcular el precio en céntimos
        const totalPrice = calculateBookingPrice(data.volume_l, trip);

        // Actualizar reserva
        return bookingRepository.update(bookingId, {
            cargo_description: data.cargo_description.trim(),
            volume_l: data.volume_l,
            weight_g: data.weight_g,
            total_price_cents: totalPrice
        }, transaction);
    });
};

//----------------------------------------
//CONFIRMA UNA RESERVA PENDIENTE
//Comprueba volumen y peso disponible
//Guarda el viaje en una transacción para evitar reservas simultáneas
//-------------------------------------------------
const confirm = async(bookingId:number, userId: number) =>{
    return connection.transaction(async (transaction) =>{
        const booking = await Booking.findByPk(bookingId, {transaction});

        if (!booking) {
            throw new HttpError(404, "Reserva no encontrada");
        }

        //Bloquear el viaje durante la operación
        const trip = await Trip.findByPk(booking.trip_id, {transaction, lock: transaction.LOCK.UPDATE});
        
        if (!trip) {
            throw new HttpError(404, "Viaje no encontrado");
        }
        // Comprobar que el viaje pertenece al transportista
        if (trip.carrier_id !== userId){
            throw new HttpError(403, "No tienes permiso para confirmar la reserva");
        }

        //Validación de que el viaje existe, está publicado y todavía no ha salido
        validateTripAvailability(trip);     
        
        // Volver a consultar la reserva después de obtener el bloqueo
        const currentBooking = await Booking.findByPk(bookingId, {transaction});
        if (!currentBooking) {
            throw new HttpError(404, "Reserva no encontrada");
        }
                
        if (currentBooking.status !== "pending"){
            throw new HttpError(409, "Sólo se pueden confirmar reservas pendientes");
        }

        //Obtener las reservas que consumen capacidad
        const bookings = await Booking.findAll({
            where:{trip_id: trip.id, status: {[Op.in]:CAPACITY_STATUSES}},
            transaction
        });

        //Capacidad ocupada
        const usedVolume = bookings.reduce((total, item) => total + item.volume_l,0);
        const usedWeight = bookings.reduce((total, item) => total + item.weight_g,0);

        //Comprobar que el volumen de la nueva carga no excede la capacidad total
        if (usedVolume + currentBooking.volume_l > trip.capacity_l){
            throw new HttpError(409, "No hay capacidad de volumen suficiente");
        }
        //Comprobar que el peso de la nueva carga no excede la capacidad total
        if (usedWeight + currentBooking.weight_g > trip.capacity_g){
            throw new HttpError(409, "No hay capacidad de peso suficiente");
        }

        //Confirmar reserva
        return currentBooking.update({status: "confirmed"}, {transaction});
    });
};

//-----------------------------------------------
//CANCELA UNA RESERVA EL CLIENTE
//cliente: puede cancelar sus reservas pendientes o confirmadas mientras el viaje siga publicado
//Guarda el motivo de la cancelación
//Al pasar la reserva al estado cancelado deja de consumir capacidad
//-------------------------------------------------
const cancel = async (bookingId:number, userId:number, data: CancelBookingData) =>{
    return connection.transaction(async (transaction) =>{
        const booking = await Booking.findByPk(bookingId, {transaction});

        if (!booking) {
            throw new HttpError(404, "Reserva no encontrada");
        }
 
        //Bloquear el viaje durante la operación
        const trip = await Trip.findByPk(booking.trip_id, {transaction, lock: transaction.LOCK.UPDATE});

        // Comprobar que el viaje existe
        if (!trip) {
            throw new HttpError(404, "Viaje no encontrado");
        }

        // Volver a consultar la reserva después de obtener el bloqueo
        const currentBooking = await Booking.findByPk(bookingId, {transaction});

        if (!currentBooking) {
            throw new HttpError(404, "Reserva no encontrada");
        }

        // Comprobar que la reserva pertenece al cliente
        if (currentBooking.client_id !== userId){
            throw new HttpError(403, "No tienes permiso para cancelar esta reserva");
        }

        // Comprobar que se puede cancelar
        if (currentBooking.status !== "pending" && currentBooking.status !== "confirmed"){
            throw new HttpError(409, "La reserva no se puede cancelar");
        }

        // Validar que el viaje está disponible
        validateTripAvailability(trip);
        // Validar el motivo de la cancelación
        if (typeof data.cancel_description !== "string" || !data.cancel_description.trim()) {
            throw new HttpError(400, "Debes introducir un motivo de la cancelación");
        }
        
        return bookingRepository.cancel(bookingId, data.cancel_description.trim(), transaction);
    });
};

//--------------------------------------------
//RECHAZA UNA RESERVA EL CLIENTE
//transportista: puede rechazar una reserva pendiente.
//No puede rechazar una reserva confirmada, para eso tendrá que cancelar el viaje completo
//--------------------------------------------
const reject = async(bookingId:number, userId: number) =>{
    return connection.transaction(async (transaction) =>{
        const booking = await Booking.findByPk(bookingId, {transaction});

        if (!booking) {
            throw new HttpError(404, "Reserva no encontrada");
        }

        //Bloquear el viaje durante la operación
        const trip = await Trip.findByPk(booking.trip_id, {transaction, lock: transaction.LOCK.UPDATE});
        
        if (!trip) {
            throw new HttpError(404, "Viaje no encontrado");
        }
        if (trip.carrier_id !== userId) {
            throw new HttpError(403, "No tienes permiso para rechazar la reserva");
        }
        //Validación de que el viaje existe, está publicado y todavía no ha salido
        validateTripAvailability(trip);

        // Volver a consultar la reserva después de obtener el bloqueo
        const currentBooking = await Booking.findByPk(bookingId, {transaction});

        if (!currentBooking) {
            throw new HttpError(404, "Reserva no encontrada");
        }
        if (currentBooking.status !== "pending") {
            throw new HttpError(409, "Solo se pueden rechazar reservas pendientes");
        }
        return currentBooking.update({status:"rejected"}, {transaction});
    });
};

// ---------------------- FUNCIONES INTERNAS PARA TRIPS ---------------------- //
// Comprobar si un viaje tiene alguna reserva, independientemente de su estado
const hasBookingsByTripId = async (
    tripId: number,
    transaction: Transaction
): Promise<boolean> => {
    return await bookingRepository.existsByTripId(tripId, transaction);
};


// Obtener volumen y peso comprometidos de un viaje
const getCommittedCapacityByTripId = async (
    tripId: number,
    transaction: Transaction
): Promise<BookingCapacity> => {
    return await bookingRepository.getCommittedCapacityByTripId(
        tripId,
        transaction
    );
};

// Obtener las reservas pendientes de un viaje
const getPendingBookingsByTripId = async (
    tripId: number,
    transaction: Transaction
): Promise<PendingBooking[]> => {
    return await bookingRepository.getPendingBookingsByTripId(
        tripId,
        transaction
    );
};

// Comprobar si un viaje tiene reservas confirmadas
const hasConfirmedBookingsByTripId = async (
    tripId: number,
    transaction: Transaction
): Promise<boolean> => {
    return await bookingRepository.hasConfirmedBookingsByTripId(
        tripId,
        transaction
    );
};

// Rechazar reservas de un viaje según sus estados actuales
const rejectBookingsByTripId = async (
    tripId: number,
    statuses: BookingStatus[],
    transaction: Transaction
): Promise<number> => {

    return await bookingRepository.rejectBookingsByTripId(
        tripId,
        statuses,
        transaction
    );
};

// Actualizar las reservas al iniciar un viaje
const startTripBookings = async (
    tripId: number,
    transaction: Transaction
): Promise<number> => {

    return await bookingRepository.startTripBookings(
        tripId,
        transaction
    );
};

// Actualizar las reservas al finalizar un viaje
const completeTripBookings = async (
    tripId: number,
    transaction: Transaction
): Promise<number> => {

    return await bookingRepository.completeTripBookings(
        tripId,
        transaction
    );
};

export{
    getAll,
    getById,
    create,
    update,
    confirm,
    cancel,
    reject,
    hasBookingsByTripId,
    getCommittedCapacityByTripId,
    getPendingBookingsByTripId,
    hasConfirmedBookingsByTripId,
    rejectBookingsByTripId,
    startTripBookings,
    completeTripBookings    
} 
