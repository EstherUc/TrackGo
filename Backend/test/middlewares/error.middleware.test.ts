import { describe, it, expect, vi } from "vitest";
import express from "express";
import type { Request, Response } from "express";
import request from "supertest";

import {
    notFound,
    errorHandler
} from "../../src/middlewares/error.middleware.ts";

import { HttpError } from "../../src/utils/HttpError.ts";

import {
    UniqueConstraintError,
    ForeignKeyConstraintError,
    ValidationError
} from "sequelize";



// ---------------------- APLICACIÓN DE PRUEBA -------------------- //

// Crear una aplicación Express independiente del backend real
const app = express();

// Interpretar el JSON y establecer un límite para probar su tamaño
app.use(express.json({ limit: "1kb" }));


// ---------------------- RUTAS DE PRUEBA -------------------- //

// Ruta que responde correctamente
app.get("/health", (_req, res) => {

    res.json({
        message: "La API está funcionando"
    });
});

// Ruta que genera un error personalizado
app.get("/test/http-error", () => {

    throw new HttpError(403, "Acceso denegado");
});

// Ruta que genera un error de duplicidad de Sequelize
app.get("/test/unique", () => {

    throw new UniqueConstraintError({
        message: "Valor duplicado de prueba"
    });
});

// Ruta que genera un error de clave foránea
app.get("/test/foreign-key", () => {

    throw new ForeignKeyConstraintError({});
});

// Ruta que genera un error de validación de Sequelize
app.get("/test/validation", () => {

    throw new ValidationError("Datos incorrectos", []);
});


// Ruta que permite probar el procesamiento del JSON de una petición
app.post("/test/json", (_req, res) => {

    res.json({
        message: "JSON recibido correctamente"
    });
});


// Ruta que genera un error inesperado
app.get("/test/unexpected", () => {

    throw new Error(
        "Detalle interno que no debe llegar al cliente"
    );
});


// ---------------------- MIDDLEWARES -------------------- //

// Registrar los middlewares reales de gestión de errores
app.use(notFound);
app.use(errorHandler);


// ---------------------- TESTS DE GESTIÓN DE ERRORES -------------------- //

describe("Middleware de gestión de errores", () => {

    it("debe permitir acceder a una ruta existente", async () => {

        // Realizar una petición GET a una ruta existente
        const response = await request(app).get("/health");

        // Comprobar el código de respuesta HTTP
        expect(response.status).toBe(200);

        // Comprobar el contenido de la respuesta
        expect(response.body).toEqual({
            message: "La API está funcionando"
        });
    });


    it("debe devolver 404 cuando la ruta no existe", async () => {

        // Realizar una petición a una ruta inexistente
        const response = await request(app)
            .get("/ruta-inexistente");

        // Comprobar que devuelve un error 404
        expect(response.status).toBe(404);

        // Comprobar el formato y el mensaje del error
        expect(response.body).toEqual({
            error: "No existe la ruta GET /ruta-inexistente"
        });
    });


    it("debe gestionar correctamente un HttpError", async () => {

        // Realizar una petición que provoca un error personalizado
        const response = await request(app)
            .get("/test/http-error");

        // Comprobar que se conserva el código HTTP del error
        expect(response.status).toBe(403);

        // Comprobar que se conserva el mensaje del error
        expect(response.body).toEqual({
            error: "Acceso denegado"
        });
    });


    // ---------------------- ERRORES DE SEQUELIZE -------------------- //

    it("debe devolver 409 ante un valor duplicado", async () => {

        // Realizar una petición que provoca un error de duplicidad
        const response = await request(app)
            .get("/test/unique");

        // Comprobar el código HTTP de conflicto
        expect(response.status).toBe(409);

        // Comprobar el formato y el mensaje de la respuesta
        expect(response.body).toEqual({
            error: "Ya existe un registro con esos datos"
        });
    });


    it("debe devolver 409 ante un conflicto de clave foránea", async () => {

    // Realizar una petición que provoca un error de clave foránea
    const response = await request(app)
        .get("/test/foreign-key");

    // Comprobar el código HTTP de conflicto
    expect(response.status).toBe(409);

    // Comprobar el formato y el mensaje de la respuesta
    expect(response.body).toEqual({
        error: "La operación entra en conflicto con otros registros"
        });
    });

    it("debe devolver 400 ante un error de validación", async () => {

    // Realizar una petición que provoca un error de validación
    const response = await request(app)
        .get("/test/validation");

    // Comprobar que devuelve un error 400
    expect(response.status).toBe(400);

    // Comprobar el formato y el mensaje de la respuesta
    expect(response.body).toEqual({
        error: "Hay datos que no son válidos"
        });
    });


    // ---------------------- ERRORES DE EXPRESS -------------------- //

    it("debe devolver 400 cuando recibe un JSON inválido", async () => {

        // Realizar una petición POST con un JSON mal escrito
        const response = await request(app)
            .post("/test/json")
            .set("Content-Type", "application/json")
            .send('{"origin_id": 1057 "destination_id": 4455}');

        // Comprobar el código HTTP de petición incorrecta
        expect(response.status).toBe(400);

        // Comprobar el mensaje devuelto por el middleware
        expect(response.body).toEqual({
            error: "El cuerpo de la petición no contiene un JSON válido"
        });
    });


    it("debe devolver 413 cuando se supera el tamaño permitido", async () => {

    // Realizar una petición con un cuerpo superior al límite permitido
    const response = await request(app)
        .post("/test/json")
        .send({
            description: "a".repeat(2048)
        });

    // Comprobar el código HTTP de contenido demasiado grande
    expect(response.status).toBe(413);

    // Comprobar el mensaje devuelto por el middleware
    expect(response.body).toEqual({
        error: "El tamaño de la petición supera el límite permitido"
        });
    });


    it("debe devolver 415 ante un charset no admitido", async () => {

    // Realizar una petición JSON con un juego de caracteres no admitido
    const response = await request(app)
        .post("/test/json")
        .set(
            "Content-Type",
            "application/json; charset=iso-8859-1"
        )
        .send('{"name": "Prueba"}');

    // Comprobar el código HTTP de formato no admitido
    expect(response.status).toBe(415);

    // Comprobar el mensaje devuelto por el middleware
    expect(response.body).toEqual({
        error: "La codificación de la petición no está admitida"
        });
    });


    it("debe devolver 415 ante un content-encoding no admitido", async () => {

    // Realizar una petición con una codificación de contenido no admitida
    const response = await request(app)
        .post("/test/json")
        .set("Content-Type", "application/json")
        .set("Content-Encoding", "desconocido")
        .send('{"name": "Prueba"}');

    // Comprobar el código HTTP de formato no admitido
    expect(response.status).toBe(415);

    // Comprobar el mensaje devuelto por el middleware
    expect(response.body).toEqual({
        error: "La codificación de la petición no está admitida"
        });
    });


    // ---------------------- ERRORES INESPERADOS -------------------- //

    it("debe devolver 500 sin exponer información interna", async () => {

        // Evitar que el error provocado aparezca en la consola del test
        const consoleSpy = vi.spyOn(console, "error")
            .mockImplementation(() => {});

        try {

            // Realizar una petición que provoca un error inesperado
            const response = await request(app)
                .get("/test/unexpected");

            // Comprobar el código HTTP de error interno
            expect(response.status).toBe(500);

            // Comprobar que no se exponen detalles internos
            expect(response.body).toEqual({
                error: "Error interno del servidor"
            });

        } finally {

            // Restaurar el comportamiento original de console.error
            consoleSpy.mockRestore();
        }
    });



    // ---------------------- RESPUESTA YA INICIADA -------------------- //

    it("debe delegar el error si la respuesta ya se ha iniciado", () => {
    
        // Crear un error de prueba
        const error = new Error("Error con respuesta iniciada");
    
        // Simular una petición de Express
        const req = {} as Request;
    
        // Simular los métodos de respuesta de Express
        const status = vi.fn();
        const json = vi.fn();
    
        // Simular una respuesta cuyas cabeceras ya se han enviado
        const res = {
            headersSent: true,
            status,
            json
        } as unknown as Response;
    
        // Simular la función next de Express
        const next = vi.fn();
    
        // Ejecutar directamente el middleware
        errorHandler(error, req, res, next);
    
        // Comprobar que el error se ha delegado en Express
        expect(next).toHaveBeenCalledTimes(1);
        expect(next).toHaveBeenCalledWith(error);
    
        // Comprobar que no se ha intentado enviar otra respuesta
        expect(status).not.toHaveBeenCalled();
        expect(json).not.toHaveBeenCalled();
    });





});