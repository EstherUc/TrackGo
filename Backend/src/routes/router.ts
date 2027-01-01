import { Router, type Request, type Response } from "express";
import locationRouter from "./location.routes.ts";
import bookingRouter from "./booking.routes.ts";
import AuthRouter from "./auth.routes.ts"; 
import tripRouter from "./trip.routes.ts";
import tripSearchRouter from "./trip-search.routes.ts";
import adminRouter from "./admin.routes.ts";


//Enrutador principal
const router = Router();


// Ruta para comprobar que la API responde
router.get("/health", (req: Request, res: Response) => {
    res.json({ message: "La API está funcionando" });
});


// Catálogo y búsqueda de municipios
router.use("/locations", locationRouter);
router.use("/bookings", bookingRouter);

// La parte de Auth
router.use("/auth", AuthRouter);


// Publicación y gestión de viajes
router.use("/trips", tripRouter);
router.use("/trips", tripSearchRouter);


// Administración de transportistas
router.use("/admin", adminRouter);


export default router;
