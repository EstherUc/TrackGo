import { Trip, User } from "../models/models.ts";
import type { CreateTripData } from "../types/trip.types.ts"; // para crear el viaje
import type { Transaction } from "sequelize";


// ---------------------- CREAR VIAJE -------------------- //

// CREAR un nuevo viaje en la bd
async function createTrip(data: CreateTripData, transaction?: Transaction){

    // Insertar el viaje en la tabla trips
    return await Trip.create(data, { transaction });
}


// ---------------------- CONSULTAR USUARIO -------------------- //

// Buscar usuario por ID. (Obtener los datos del usuario que quiere publicar un viaje)
async function findTripPublisherById( userId: number, transaction?: Transaction){

    return await User.findByPk(userId, {
        attributes: ["id", "role", "verification_status"],  //utilizamos attributes porque no necesitamos recuperar todos los datos
        transaction
    });
}






export {
    createTrip,
    findTripPublisherById
}