import { 
    type InferAttributes, 
    type InferCreationAttributes, 
    type Transaction, 
    type WhereOptions,
    Op } from "sequelize";

import Booking from "../models/booking.model.ts";
import Trip from  "../models/trip.model.ts";
import User from "../models/user.model.ts";

import type { BookingStatus } from "../models/booking.model.ts";
import type { BookingCapacity, PendingBooking } from "../types/booking.types.ts";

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

// Cancelar una reserva
const cancel = async (
    id: number,
    cancel_description: string,
    transaction?: Transaction
): Promise<Booking | null> => {
    const booking = await Booking.findByPk(id, { transaction });

    if (!booking) {
        return null;
    }

    return await booking.update({
        status: "cancelled",
        cancel_description
    }, { transaction });
};

// ---------------------- FUNCIONES INTERNAS PARA TRIPS ---------------------- //

// Comprobar si un viaje tiene alguna reserva, independientemente de su estado
// Para impedir que se modifiquen las tarifas después de recibir la primera solicitud.
const existsByTripId = async (
    tripId: number,
    transaction: Transaction
): Promise<boolean> => {
    const booking = await Booking.findOne({
        attributes: ["id"],
        where: { trip_id: tripId },
        transaction
    });

    return booking !== null;
};

// Obtener volumen y peso comprometidos de un viaje
// Para comprobar que una reducción de capacidad no deja la oferta por debajo de lo ya comprometido
const getCommittedCapacityByTripId = async (
    tripId: number,
    transaction: Transaction
): Promise<BookingCapacity> => {

    const bookings = await Booking.findAll({
        attributes: ["volume_l", "weight_g"],
        where: {
            trip_id: tripId,
            status: {
                [Op.in]: ["confirmed", "in_transit", "delivered"]
            }
        },
        transaction
    });

    return bookings.reduce(
        (total, booking) => ({
            volume_l: total.volume_l + booking.volume_l,
            weight_g: total.weight_g + booking.weight_g
        }),
        { volume_l: 0, weight_g: 0 }
    );
};

// Obtener las reservas pendientes de un viaje
// para identificar qué solicitudes pendientes dejan de caber al reducir la capacidad.
const getPendingBookingsByTripId = async (
    tripId: number,
    transaction: Transaction
): Promise<PendingBooking[]> => {

    return await Booking.findAll({
        attributes: ["id", "volume_l", "weight_g"],
        where: {
            trip_id: tripId,
            status: "pending"
        },
        transaction
    });
};

// Comprobar si un viaje tiene reservas confirmadas
// para decidir si se pueden modificar las condiciones esenciales del viaje
const hasConfirmedBookingsByTripId = async (
    tripId: number,
    transaction: Transaction
): Promise<boolean> => {

    const booking = await Booking.findOne({
        attributes: ["id"],
        where: {
            trip_id: tripId,
            status: "confirmed"
        },
        transaction
    });

    return booking !== null;
};

// Rechazar reservas de un viaje según sus estados actuales
// para rechazar reservas como consecuencia de una modificación de condiciones esenciales o de la cancelación del viaje.
const rejectBookingsByTripId = async (
    tripId: number,
    statuses: BookingStatus[],
    transaction: Transaction
): Promise<number> => {

    const [affectedRows] = await Booking.update(
        { status: "rejected" },
        {
            where: {
                trip_id: tripId,
                status: {
                    [Op.in]: statuses
                }
            },
            transaction
        }
    );

    return affectedRows;
};

// Actualizar las reservas al iniciar un viaje
// para acompañar la transición del viaje de published a in_transit
const startTripBookings = async (
    tripId: number,
    transaction: Transaction
): Promise<number> => {

    const [affectedRows] = await Booking.update(
        {
            status: "rejected"
        },
        {
            where: {
                trip_id: tripId,
                status: "pending"
            },
            transaction
        }
    );

    const [affectedRowsConfirmed] = await Booking.update(
        {
            status: "in_transit"
        },
        {
            where: {
                trip_id: tripId,
                status: "confirmed"
            },
            transaction
        }
    );

    return affectedRows + affectedRowsConfirmed;
};

// Actualizar las reservas al finalizar un viaje
// para acompañar la transición del viaje de in_transit a completed.
const completeTripBookings = async (
    tripId: number,
    transaction: Transaction
): Promise<number> => {

    const [affectedRows] = await Booking.update(
        {
            status: "delivered"
        },
        {
            where: {
                trip_id: tripId,
                status: "in_transit"
            },
            transaction
        }
    );

    return affectedRows;
};

export default {
    findAll,
    findById,
    create,
    update,
    updateStatus,
    cancel,
    existsByTripId,
    getCommittedCapacityByTripId,
    getPendingBookingsByTripId,
    hasConfirmedBookingsByTripId,
    rejectBookingsByTripId,
    startTripBookings,
    completeTripBookings
};