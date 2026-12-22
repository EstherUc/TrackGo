import type { Request, RequestHandler } from "express";

import type { CreateTripBody } from "../types/trip.types.ts";
import { publishTrip } from "../services/trip.service.ts";
import { HttpError } from "../utils/HttpError.ts";



// Tipo provisional hasta integrar los tipos de autenticación - HACK
type AuthenticatedRequest = Request & {
    user?: {
        userId?: unknown;
    };
};



// ---------------------- PUBLICAR VIAJE -------------------- //

const publishTripController: RequestHandler = async (req, res) => {

    const userId = (req as AuthenticatedRequest).user?.userId; // Obtener el identificador del usuario autenticado

    // Comprobar que existe un identificador de usuario válido
    if ( typeof userId !== "number" || !Number.isInteger(userId) || userId <= 0 ) {
        throw new HttpError(401, "No autorizado");
    }

    const body: CreateTripBody = req.body; // Obtener los datos previamente validados
    const trip = await publishTrip(body, userId); // Publicar el viaje mediante el servicio

    // Devolver el viaje creado
    res.status(201).json({ data: trip });
};




export {
    publishTripController
};