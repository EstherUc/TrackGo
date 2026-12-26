import { Router } from "express";
import { publishTripController, getMyTripsController } from "../controllers/trip.controller.ts";
import { publishTripValidator, myTripsValidator } from "../validators/trip.validator.ts";
import { validateRequest } from "../middlewares/validation.middleware.ts";
import isAuthenticated from "../middlewares/isAuthenticated.middleware.ts";



// ---------------------- RUTAS DE VIAJES -------------------- //

const tripRouter = Router();

tripRouter.post( "/", isAuthenticated, publishTripValidator, validateRequest, publishTripController); // Publicar un viaje
tripRouter.get("/my-trips",isAuthenticated, myTripsValidator, validateRequest, getMyTripsController); // Consultar los viajes propios del transportista autenticado




export default tripRouter;