import { Router } from "express";
import bookingController from "../controllers/booking.controller.ts";
import isAuthenticated from "../middlewares/isAuthenticated.middleware.ts";
import { validateRequest } from "../middlewares/validation.middleware.ts";
import { bookingIdValidator, createBookingValidator, updateBookingValidator, cancelBookingValidator } from "../validators/booking.validator.ts";

const bookingsRouter = Router();

//Consultas
bookingsRouter.get("/", isAuthenticated, bookingController.getAll); //Consultar reservas según el rol
bookingsRouter.get("/:id", isAuthenticated, bookingIdValidator, validateRequest, bookingController.getById); //Consultar detalle de la reserva

//Creación y modificación
bookingsRouter.post("/", isAuthenticated, createBookingValidator, validateRequest, bookingController.create); //Crear una reserva cliente
bookingsRouter.patch("/:id", isAuthenticated, bookingIdValidator, updateBookingValidator, validateRequest, bookingController.update); //Modificar una reserva pendiente cliente

//Acciones sobre reservas
bookingsRouter.patch("/:id/confirm", isAuthenticated, bookingIdValidator, validateRequest, bookingController.confirm); //Confirmar una reserva transportista
bookingsRouter.patch("/:id/cancel", isAuthenticated, bookingIdValidator, cancelBookingValidator, validateRequest, bookingController.cancel); //Cancelar una reserva cliente
bookingsRouter.patch("/:id/reject", isAuthenticated, bookingIdValidator, validateRequest, bookingController.reject); //Rechazar una reserva transportista

export default bookingsRouter;

