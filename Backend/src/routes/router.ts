import { Router, type Request, type Response} from "express";
import bookingsRouter from "./bookings.routes.ts";

//enrutador principal
const router = Router();

//ruta para comprobar que la API responde
router.get("/health", (req: Request, res: Response) => {
  res.json({ message: "La API está funcionando" });
});

router.use("/bookings", bookingsRouter);

export default router;