import { Router } from "express";
import bookingController from "../controllers/booking.controller.ts";

const bookingsRouter = Router();

//Consultas
bookingsRouter.get("/", bookingController.getAll); //Consultar reservas según el rol
bookingsRouter.get("/:id", bookingController.getById); //Consultar detalle de la reserva

//Creación y modificación
bookingsRouter.post("/", bookingController.create); //Crear una reserva cliente
bookingsRouter.patch("/:id", bookingController.update); //Modificar una reserva pendiente cliente

//Acciones sobre reservas
bookingsRouter.patch("/:id/confirm", bookingController.confirm); //Confirmar una reserva transportista
bookingsRouter.patch("/:id/cancel", bookingController.cancel); //Cancelar una reserva cliente
bookingsRouter.patch("/:id/reject", bookingController.reject); //Rechazar una reserva transportista

export default bookingsRouter;
