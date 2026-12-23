import { 
    type InferAttributes, 
    type InferCreationAttributes, 
    type Transaction, 
    type WhereOptions } from "sequelize";

import Booking from "../models/booking.model.ts";
import Trip from  "../models/trip.model.ts";
import User from "../models/user.model.ts";

import type { BookingStatus } from "../models/booking.model.ts";

//Asociaciones con otras tablas para consultar reservas
const includeAssociations = [
    {
        model: Trip,
        as: "trip",
        include: [
            {
                model: User,
                as: "carrier"
            }
        ]
    },
    {
        model: User,
        as: "client"
    }
];

//Obtener todas las reservas
const findAll = async (
    where: WhereOptions<InferAttributes<Booking>> = {},
    transaction?: Transaction
): Promise<Booking[]> => {
    return await Booking.findAll({
        where,
        include: includeAssociations,
        transaction
    });
};

//Buscar reserva por id
const findById = async (
    id: number,
    transaction?: Transaction
): Promise<Booking | null> => {
    return await Booking.findByPk(id, {
        include: includeAssociations,
        transaction
    });
};

//Crear reserva
const create = async(
    data: Omit<InferCreationAttributes<Booking>, "id" | "created_at" | "updated_at">,
    transaction?: Transaction
): Promise<Booking> => {
    return await Booking.create(data, {transaction});
};

// Modificar reserva
const update = async (
    id: number,
    data: Partial<Pick<Booking,
        "cargo_description" |
        "volume_l" |
        "weight_g" |
        "total_price_cents"
    >>,
    transaction?: Transaction
): Promise<Booking | null> => {
    const booking = await Booking.findByPk(id, { transaction });
    if (!booking) {
        return null;
    }

    return await booking.update(data, { transaction });
};

// Cambiar estado de la reserva
const updateStatus = async (
    id: number,
    status: BookingStatus,
    transaction?: Transaction
): Promise<Booking | null> => {
    const booking = await Booking.findByPk(id, { transaction });
    if (!booking) {
        return null;
    }

    return await booking.update({ status }, { transaction });
};

export default {
    findAll,
    findById,
    create,
    update,
    updateStatus
};