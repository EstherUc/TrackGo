import { Router } from "express";
import {
    publishTripController,
    getMyTripsController,
    updateTripController,
    cancelTripController,
    startTripController,
    completeTripController
} from "../controllers/trip.controller.ts";

import {
    publishTripValidator,
    myTripsValidator,
    updateTripValidator,
    tripIdValidator,
    cancelTripValidator
} from "../validators/trip.validator.ts";
import { validateRequest } from "../middlewares/validation.middleware.ts";
import isAuthenticated from "../middlewares/isAuthenticated.middleware.ts";
import authorizeRole from "../middlewares/authorizeRole.middleware.ts";
import requireVerification from "../middlewares/requireVerification.middleware.ts";




// ---------------------- RUTAS DE VIAJES -------------------- //

const tripRouter = Router();

const carrierOnly = authorizeRole("carrier"); // Middleware para restringir el acceso a transportistas

tripRouter.post( "/", isAuthenticated, carrierOnly, requireVerification, publishTripValidator, validateRequest, publishTripController); // Publicar un viaje
tripRouter.get("/my-trips", isAuthenticated, carrierOnly, myTripsValidator, validateRequest, getMyTripsController); // Consultar los viajes del transportista autenticado
tripRouter.patch("/:id", isAuthenticated, carrierOnly, requireVerification, updateTripValidator, validateRequest, updateTripController); // Editar un viaje
tripRouter.post("/:id/cancel", isAuthenticated, carrierOnly, requireVerification, tripIdValidator, cancelTripValidator, validateRequest, cancelTripController); // Cancelar un viaje
tripRouter.post("/:id/start", isAuthenticated, carrierOnly, requireVerification, tripIdValidator, validateRequest, startTripController); // Iniciar un viaje 
tripRouter.post("/:id/complete", isAuthenticated, carrierOnly, requireVerification, tripIdValidator, validateRequest, completeTripController);// Finalizar un viaje 




export default tripRouter;