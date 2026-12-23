import { Router, type Request, type Response } from "express";
import locationRouter from "./location.routes.ts";
import bookingsRouter from "./bookings.routes.ts";
import AuthRouter from "./auth.routes.ts"; 

//Enrutador principal
const router = Router();

// Ruta para comprobar que la API responde
router.get("/health", (req: Request, res: Response) => {
    res.json({ message: "La API está funcionando" });
});

// Catálogo y búsqueda de municipios
router.use("/locations", locationRouter);
router.use("/bookings", bookingsRouter);

// La parte de Auth
router.use("/auth", AuthRouter);


export default router;
