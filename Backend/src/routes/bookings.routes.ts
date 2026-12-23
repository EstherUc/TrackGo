import { Router } from "express";
import bookingsController from "../controllers/bookings.controller.ts";

const bookingsRouter = Router();

//Consultas
bookingsRouter.get("/", bookingsController.getAll); //Consultar reservas según el rol
bookingsRouter.get("/:id", bookingsController.getById); //Consultar detalle de la reserva

//Creación y modificación
bookingsRouter.post("/", bookingsController.create); //Crear una reserva cliente
bookingsRouter.patch("/:id", bookingsController.update); //Modificar una reserva pendiente cliente

//Acciones sobre reservas
bookingsRouter.patch("/:id/confirm", bookingsController.confirm); //Confirmar una reserva transportista
bookingsRouter.patch("/:id/cancel", bookingsController.cancel); //Cancelar una reserva cliente
bookingsRouter.patch("/:id/reject", bookingsController.reject); //Rechazar una reserva transportista

export default bookingsRouter;
