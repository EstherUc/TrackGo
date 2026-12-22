import type { RequestHandler, ErrorRequestHandler } from "express";
import { HttpError } from "../utils/HttpError.ts";
import { UniqueConstraintError, ForeignKeyConstraintError, ValidationError} from "sequelize";


/**
 * Gestionar las peticiones a rutas inexistentes.
 *
 * @param req - Método y ruta de la petición
 * @param res - No se utiliza
 * @param next - Traslada el error 404 al errorHandler
 */
export const notFound: RequestHandler = (req, _res, next) => {

    next(new HttpError( 404, `No existe la ruta ${req.method} ${req.path}` ));
};



/**
 * Manejador centralizado de errores de la aplicación
 *
 * @param err - Error lanzado o recibido mediante next(error)
 * @param req - No se utiliza
 * @param res - Respuesta HTTP
 * @param next - Delega el error en Express si es necesario
 */
export const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, next) => { //como no sabemos de antemano que tipo de error se va a recibir se utiliza unknown

    // Si ya se empezó a enviar una respuesta, delegamos en Express (para que errorHandler no intente enviar una segunda)
    if (res.headersSent) {
        next(err);
        return;
    }

    // Errores controlados por nosotros (que traen su código): 400, 401, 403, 404, etc.
    if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message });
        return;
    }


    // Gestionar los errores por valores duplicados en campos UNIQUE
    if (err instanceof UniqueConstraintError) {

        res.status(409).json({ error: "Ya existe un registro con esos datos" });
        return;
    }

    // Gestionar los conflictos con claves foráneas
    if (err instanceof ForeignKeyConstraintError) {

        res.status(409).json({ error: "La operación entra en conflicto con otros registros" });
        return;
    }


    // Gestionar los datos que incumplen las validaciones de Sequelize
    if (err instanceof ValidationError) {

        res.status(400).json({ error: "Hay datos que no son válidos" });
        return;
    }


    // Gestionar los errores del procesamiento de peticiones HTTP
    if (err instanceof Error && "type" in err) {

        // Gestionar errores al interpretar el JSON de la petición
        if (err.type === "entity.parse.failed") {
        
            res.status(400).json({ error: "El cuerpo de la petición no contiene un JSON válido" });
            return;
        }

        // Gestionar peticiones que superan el tamaño máximo permitido
        if (err.type === "entity.too.large") {
        
            res.status(413).json({ error: "El tamaño de la petición supera el límite permitido"});
            return;
        }

        // Gestionar codificaciones no admitidas por Express
        if (err.type === "charset.unsupported" || err.type === "encoding.unsupported" ) {
        
            res.status(415).json({ error: "La codificación de la petición no está admitida"});
            return;
        }


    }



    // Registrar los errores inesperados
    if (process.env.NODE_ENV !== "production") {

        // Mostrar el error completo durante el desarrollo
        console.error("Error inesperado:", err);

    } else {

        // Registrar información básica y no sensible en producción
        console.error("Error inesperado:", {
            timestamp: new Date().toISOString(),
            type: err instanceof Error ? err.name : "UnknownError"
        });
    }



    // Cualquier otro error
    res.status(500).json({ error: "Error interno del servidor" });


};


