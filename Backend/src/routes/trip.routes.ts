import { Router } from "express";
import { publishTripController } from "../controllers/trip.controller.ts";
import { publishTripValidator } from "../validators/trip.validator.ts";
import { validateRequest } from "../middlewares/validation.middleware.ts";
import isAuthenticated from "../middlewares/isAuthenticated.middleware.ts";



// ---------------------- RUTAS DE VIAJES -------------------- //

const tripRouter = Router();

// Publicar un viaje
// TODO: incorporar los middlewares de autenticación y permisos
tripRouter.post( "/", isAuthenticated, publishTripValidator, validateRequest, publishTripController);



export default tripRouter;