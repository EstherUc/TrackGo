//CAS PENDIENTE. Cuando integremos la autenticación el controlador los recibirá del usuario autenticado, 
// por ahora recibimos el usuario y el rol como parámetros

import {Op} from "sequelize";
import connection from  "../config/db.ts";

import Booking from "../models/booking.model.ts";
import Trip from "../models/trip.model.ts";

import bookingsRepository from "../repositories/bookings.repository.ts";
import type { BookingStatus } from "../models/booking.model.ts";

//Estados de las reservas que consumen capacidad
const CAPACITY_STATUSES: BookingStatus[] = [
    "confirmed",
    "in_transit",
    "delivered"
];

//Roles de usuarios
type UserRole = "client" | "carrier" | "admin"

//Datos necesarios para crear una reserva
interface CreateBookingData{
    trip_id: number;
    cargo_description: string;
    volume_l:number;
    weight_g: number;
}

//Datos modificables de una reserva
interface UpdateBookingData{
    cargo_description:string;
    volume_l:number;
    weight_g:number;
}

//--------------------------------------
//Obtiene todas las reservas
//cliente: sus reservas
//transportista: reservas de sus viajes
//admin: todas
//--------------------------------------
export const getAll = async(userId: number, role: UserRole) => {
    if (role === "admin"){
        return bookingsRepository.findAll();
    }

    if (role === "client"){
        return bookingsRepository.findAll({client_id: userId});
    }

    //viajes del transportista
    const trips = await Trip.findAll({where:{carrier_id:userId}, attributes: ["id"]});
    const tripIds = trips.map(trip => trip.id);
    if (tripIds.length === 0) {return [];}
    return bookingsRepository.findAll({trip_id: {[Op.in]: tripIds}})
};

//-----------------------------------------
//Obtiene el detalle de la reserva
//cliente: sus reservas
//transportista: reservas de sus viajes
//administrador: cualquiera
//-----------------------------------------
export const getById = async(bookingId:number, userId:number, role: UserRole) =>{
    const booking = await bookingsRepository.findById(bookingId);

    if (!booking) {
        throw new Error("Reserva no encontrada");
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

    throw new Error("No tiene permiso para consultar esta reserva");
}

//-------------------------------------------------------------------------------------
//Crea una reserva
//Comprueba que el viaje existe, está publicado y todavía no ha llegado su fecha de salida
//Calcula el precio en el servidor y crea la reserva como "pending"
//-------------------------------------------------------------------------------------
export const create = async(userId:number, data:CreateBookingData)=>{
    return connection.transaction(async (transaction) =>{
        
        const trip = await Trip.findByPk(data.trip_id, {transaction, lock:transaction.LOCK.UPDATE});

        if (!trip){
            throw new Error("El viaje no existe");
        }
        if (trip.status !== "published"){
            throw new Error("El viaje no está disponible");
        }
        if (new Date(trip.departure_at).getTime() <= Date.now()){
            throw new Error("El viaje ya ha salido");
        }

        //Validación de los datos introducidos
        if (!data.cargo_description.trim()){
            throw new Error("Debes introducir una descripción");
        }
        if (!Number.isInteger(data.volume_l) || data.volume_l <= 0){
            throw new Error("El volumen debe ser un valor positivo");
        }
        if (!Number.isInteger(data.weight_g) || data.weight_g <= 0) {
            throw new Error("El peso debe ser un valor positivo");
        }

        //Precio en centimos
        const basePrice = Math.ceil(data.volume_l * trip.price_per_m3_cents/1000);
        const totalPrice = Math.max(trip.min_price_cents, basePrice);

        //Crear reserva
        return bookingsRepository.create({
            trip_id: data.trip_id,
            client_id: userId,
            cargo_description: data.cargo_description.trim(),
            volume_l: data.volume_l,
            weight_g: data.weight_g,
            total_price_cents: totalPrice,
            status: "pending"
        }, transaction);
    });

};

//--------------------------------------------------
//Modifica una reserva pendiente
//cliente: puede modificar la descripción, el volumen y el peso
//El precio se vuelve a calcular en el servidor
//---------------------------------------------------
export const update = async(bookingId:number, userId:number, data:UpdateBookingData) => {
    return connection.transaction(async (transaction) =>{

        const booking = await bookingsRepository.findById(bookingId, transaction);

        if (!booking) {
            throw new Error("Reserva no encontrada");
        }
        if (booking.client_id !== userId){
            throw new Error ("No tienes permiso para modificar esta reserva");
        }
        if (booking.status !== "pending"){
            throw new Error("Sólo se pueden modificar reservas pendientes");
        }
            
        const trip = await Trip.findByPk(booking.trip_id, {transaction, lock: transaction.LOCK.UPDATE});

        if (!trip || trip.status !== "published"){
            throw new Error("El viaje ya no está disponible");
        }
        if (new Date(trip.departure_at).getTime() <= Date.now()){
            throw new Error("El viaje ya ha salido");
        }

        //Validación de los datos introducidos
        if (!data.cargo_description.trim()){
            throw new Error("Debes introducir una descripción");
        }
        if (!Number.isInteger(data.volume_l) || data.volume_l <= 0){
            throw new Error("El volumen debe ser un valor positivo");
        }
        if (!Number.isInteger(data.weight_g) || data.weight_g <= 0) {
            throw new Error("El peso debe ser un valor positivo");
        }

        //Precio en centimos
        const basePrice = Math.ceil(data.volume_l * trip.price_per_m3_cents/1000);
        const totalPrice = Math.max(trip.min_price_cents, basePrice);

        return bookingsRepository.update(bookingId, {
            cargo_description: data.cargo_description.trim(),
            volume_l: data.volume_l,
            weight_g: data.weight_g,
            total_price_cents: totalPrice        
        }, transaction);
    });
}

//----------------------------------------
//Confirmar reserva pendiente
//Comprueba volumen y peso disponible
//Guarda el viaje en una transacción para evitar reservas simultáneas
//-------------------------------------------------
export const confirm = async(bookingId:number, userId: number) =>{
    return connection.transaction(async (transaction) =>{
        const booking = await Booking.findByPk(bookingId, {transaction});

        if (!booking) {
            throw new Error("Reserva no encontrada");
        }

        //Bloquear el viaje durante la operación
        const trip = await Trip.findByPk(booking.trip_id, {transaction, lock: transaction.LOCK.UPDATE});

        if (!trip){
            throw new Error("Viaje no encontrado");
        }
        if (trip.carrier_id !== userId){
            throw new Error ("No tienes permiso para confirmar la reserva");
        }
        if (trip.status !== "published"){
            throw new Error("No se puede confirmar este tipo de reserva");
        }
        if (new Date(trip.departure_at).getTime() <= Date.now()) {
            throw new Error("El viaje ya ha salido");
        }

        if (booking.status !== "pending"){
            throw new Error("Sólo se pueden confirmar reservas pendientes");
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
        if (usedVolume + booking.volume_l > trip.capacity_l){
            throw new Error("No hay capacidad de volumen suficiente");
        }
        //Comprobar que el peso de la nueva carga no excede la capacidad total
        if (usedWeight + booking.weight_g > trip.capacity_g){
            throw new Error("No hay capacidad de peso suficiente");
        }

        //Confirmar reserva
        return booking.update({status: "confirmed"}, {transaction});
    });
};

//-----------------------------------------------
//Cancelar reserva el cliente
//cliente: puede cancelar sus reservas pendientes o confirmadas mientras el viaje siga publicado
//Al pasar la reserva al estado cancelado deja de consumir capacidad
//-------------------------------------------------
export const cancel = async (bookingId:number, userId:number) =>{
    return connection.transaction(async (transaction) =>{
        const booking = await Booking.findByPk(bookingId, {transaction});

        if (!booking) {
            throw new Error("Reserva no encontrada");
        }

        if (booking.client_id !== userId){
            throw new Error("No tienes permiso para cancelar esta reserva");
        }

        //Bloquear el viaje durante la operación
        const trip = await Trip.findByPk(booking.trip_id, {transaction, lock: transaction.LOCK.UPDATE});

        if (!trip || trip.status !== "published"){
            throw new Error("No se puede cancelar este tipo de reserva");
        }
        if (new Date(trip.departure_at).getTime() <= Date.now()) {
            throw new Error("El viaje ya ha salido");
        }

        if (booking.status !== "pending" && booking.status !== "confirmed"){
            throw new Error("La reserva no se puede cancelar");
        }
        return booking.update({status:"cancelled"}, {transaction});
    });
};

//--------------------------------------------
//Rechazar reserva el transportista
//transportista: puede rechazar una reserva pendiente.
//No puede rechazar una reserva confirmada, para eso tendrá que cancelar el viaje completo
//--------------------------------------------
export const reject = async(bookingId:number, userId: number) =>{
    return connection.transaction(async (transaction) =>{
        const booking = await Booking.findByPk(bookingId, {transaction});

        if (!booking) {
            throw new Error("Reserva no encontrada");
        }

        //Bloquear el viaje durante la operación
        const trip = await Trip.findByPk(booking.trip_id, {transaction, lock: transaction.LOCK.UPDATE});

        if (!trip || trip.carrier_id !== userId){
            throw new Error("No tienes permiso para rechazar la reserva");
        }
        if (trip.status !== "published"){
            throw new Error("No se puede rechazar este tipo de reserva");
        }
        if (new Date(trip.departure_at).getTime() <= Date.now()) {
            throw new Error("El viaje ya ha salido");
        }
        if (booking.status !== "pending") {
            throw new Error("Solo se pueden rechazar reservas pendientes");
        }
        return booking.update({status:"rejected"}, {transaction});
    });
};
