import { env } from "./config/env.ts"; // lo primero: carga y valida el .env (si falta algo, no arranca)
import express from "express";
import cors from "cors";
import router from "./routes/router.ts";
import cookieParser from "cookie-parser";
import connection from "./config/db.ts";
import { notFound, errorHandler } from "./middlewares/error.middleware.ts";
//Inicializa asociaciones entre modelos
import "./models/models.ts";

const PORT = 3000;

const app = express();

// Middlewares 
app.use(cors({ origin: env.FRONTEND_URL, credentials: true }))
app.use(express.json()) // permite leer el body de los POST en json
app.use(cookieParser()); // rellena req.cookies

app.use("/", router);

// Documentación interactiva de la API: http://localhost:3000/docs
// app.use("/docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));


// Siempre después de las rutas, y en este orden:
app.use(notFound); // Gestionar las peticiones a rutas inexistentes
app.use(errorHandler); // Middleware centralizado de gestión de errores

async function startServer() {
    const maxAttempts = 5;
    let attempts = maxAttempts;
    while (attempts) {
        try {
            await connection.authenticate();
            console.log("✅ Conexión establecida con la base de datos");
            app.listen(PORT, () => {
                console.log("✅ Aplicación en marcha")
            });
            break;
        } catch (error) {
            console.error(`Intento ${maxAttempts - attempts} No se ha podido conectar a la base de datos`, error);
        }
        attempts--;
        await new Promise((resolve, reject) => setTimeout(() => { resolve(null) }, 5000));
    }
    if (attempts === 0) {
        console.error(`no se ha podido conectar a la base de datos en ${maxAttempts} intentos`);
        process.exit(1);
    }



}

startServer();