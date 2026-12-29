import { Router } from "express";
import { publishTripController, getMyTripsController, updateTripController } from "../controllers/trip.controller.ts";
import { publishTripValidator, myTripsValidator, updateTripValidator } from "../validators/trip.validator.ts";
import { validateRequest } from "../middlewares/validation.middleware.ts";
import isAuthenticated from "../middlewares/isAuthenticated.middleware.ts";



// ---------------------- RUTAS DE VIAJES -------------------- //

const tripRouter = Router();

tripRouter.post( "/", isAuthenticated, publishTripValidator, validateRequest, publishTripController); // Publicar un viaje
tripRouter.get("/my-trips",isAuthenticated, myTripsValidator, validateRequest, getMyTripsController); // Consultar los viajes del transportista autenticado
tripRouter.patch("/:id", isAuthenticated, updateTripValidator, validateRequest, updateTripController); // Editar un viaje del transportista autenticado




export default tripRouter;