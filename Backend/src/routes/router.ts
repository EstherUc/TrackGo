import { Router, type Request, type Response} from "express";



//enrutador principal
const router = Router();

//ruta para comprobar que la API responde
router.get("/health", (req: Request, res: Response) => {
  res.json({ message: "La API está funcionando" });
});



export default router;