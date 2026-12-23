import type { RequestHandler } from "express";
import * as bookingService from "../services/bookings.service.ts";

//CAS PENDIENTE pendiente integrar autenticación obteniendo usuario y rol de la petición
//utilizamos temporalmente x-user-id y x-user-role
type UserRole = "client" | "carrier" | "admin";

const getUserData = (req: Parameters<RequestHandler>[0]) => {
    const userId = Number(req.headers["x-user-id"]);
    const role = req.headers["x-user-role"] as UserRole;

    if (!Number.isInteger(userId) || userId <= 0){
        throw new Error("Usuario no válido");
    }
    if (!["client", "carrier", "admin"].includes(role)){
        throw new Error("Rol de usuario no válido");
    }

    return {userId, role};
};


//Consultar reservas
const getAll: RequestHandler = async (req, res, next) => {
    try{
        const {userId, role} = getUserData(req);
        // const {id: userId, role} = req.user;

        const bookings = await bookingService.getAll(userId, role);

        res.status(200).json(bookings);
    } catch (error) {
        next(error);
    }
};

//Consultar detalle de una reserva
const getById: RequestHandler = async (req, res, next) => {
    try{
        const {userId, role} = getUserData(req);
        // const {id: userId, role} = req.user;

        const bookingId = Number(req.params.id);
        if (!Number.isInteger(bookingId) || bookingId <= 0){
            throw new Error("Identificador de reserva no válido");
        }

        const booking = await bookingService.getById(bookingId,userId,role);
        
        res.status(200).json(booking);
    } catch (error) {
        next(error);
    }
};

//Crear una reserva
const create: RequestHandler = async (req, res, next) => {
    try{
        const {userId} = getUserData(req);

        const booking = await bookingService.create(userId,req.body);

        res.status(201).json(booking);
    } catch (error) {
        next(error);
    }
};

//Modificar una reserva pendiente
const update: RequestHandler = async (req, res, next) => {
    try{
        const {userId} = getUserData(req);

        const bookingId = Number(req.params.id);
        if (!Number.isInteger(bookingId) || bookingId <= 0){
            throw new Error("Identificador de reserva no válido");
        }

        const booking = await bookingService.update(bookingId, userId, req.body);
      
        res.status(200).json(booking);
    } catch (error) {
        next(error);
    }
};

//Confirmar una reserva
const confirm: RequestHandler = async (req, res, next) => {
    try{
        const {userId} = getUserData(req);

        const bookingId = Number(req.params.id);
        if (!Number.isInteger(bookingId) || bookingId <= 0){
            throw new Error("Identificador de reserva no válido");
        }

        const booking = await bookingService.confirm(bookingId, userId);
        res.status(200).json(booking);
    } catch (error) {
        next(error);
    }
};

//Cancelar una reserva
const cancel: RequestHandler = async (req, res, next) => {
    try{
        const {userId} = getUserData(req);

        const bookingId = Number(req.params.id);
        if (!Number.isInteger(bookingId) || bookingId <= 0){
            throw new Error("Identificador de reserva no válido");
        }

        const booking = await bookingService.cancel(bookingId, userId);
        res.status(200).json(booking);
    } catch (error) {
        next(error);
    }
};

//Rechazar una reserva
const reject: RequestHandler = async (req, res, next) => {
    try{
        const {userId} = getUserData(req);

        const bookingId = Number(req.params.id);
        if (!Number.isInteger(bookingId) || bookingId <= 0){
            throw new Error("Identificador de reserva no válido");
        }

        const booking = await bookingService.reject(bookingId, userId);
        res.status(200).json(booking);

    } catch (error) {
        next(error);
    }
};

export default {
    getAll,
    getById,
    create,
    update,
    confirm,
    cancel,
    reject
};