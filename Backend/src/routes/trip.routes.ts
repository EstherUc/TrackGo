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

tripRouter.post( "/", isAuthenticated, publishTripValidator, validateRequest, publishTripController); // Publicar un viaje
tripRouter.get("/my-trips",isAuthenticated, myTripsValidator, validateRequest, getMyTripsController); // Consultar los viajes del transportista autenticado
tripRouter.patch("/:id", isAuthenticated, updateTripValidator, validateRequest, updateTripController); // Editar un viaje del transportista autenticado
tripRouter.post("/:id/cancel", isAuthenticated, authorizeRole("carrier"), requireVerification, tripIdValidator, cancelTripValidator, validateRequest, cancelTripController);
tripRouter.post("/:id/start", isAuthenticated,authorizeRole("carrier"), requireVerification, tripIdValidator, validateRequest,startTripController); // Iniciar un viaje el tranpostista y actualizar el estado de sus reservas
tripRouter.post("/:id/complete", isAuthenticated, authorizeRole("carrier"), requireVerification, tripIdValidator, validateRequest,completeTripController); // Finalizar un viaje del transportista verificado




export default tripRouter;