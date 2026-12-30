import type { RequestHandler } from "express";
import * as bookingService from "../services/booking.service.ts";
import { HttpError } from "../utils/HttpError.ts";

//Obtener los datos del usuario autenticado
const getUserData = (req: Parameters<RequestHandler>[0]) => {

    if (!req.user) {
        throw new HttpError(401, "No estás autenticado");
    }

    return {
        userId: req.user.id,
        role: req.user.role
    };
};


//Consultar reservas
const getAll: RequestHandler = async (req, res, next) => {
    try{
        const {userId, role} = getUserData(req);
       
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
        
        const bookingId = Number(req.params.id);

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

        const booking = await bookingService.cancel(bookingId, userId, req.body);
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