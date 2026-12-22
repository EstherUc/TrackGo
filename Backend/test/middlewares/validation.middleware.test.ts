import { describe, it, expect, vi } from "vitest";
import express from "express";
import type { Request, Response } from "express";
import request from "supertest";
import { body } from "express-validator";

import { validateRequest } from "../../src/middlewares/validation.middleware.ts";
import { errorHandler } from "../../src/middlewares/error.middleware.ts";

import { HttpError } from "../../src/utils/HttpError.ts";

// ---------------------- APLICACIÓN DE PRUEBA -------------------- //

// Crear una aplicación Express independiente del backend real
const app = express();

// Interpretar el JSON de las peticiones
app.use(express.json());

// ---------------------- RUTAS DE PRUEBA -------------------- //

// Ruta que permite comprobar la validación de varios campos
app.post(
  "/test/validation",

  // Validadores de prueba independientes de las entidades del proyecto
  [
    body("name")
      .isString()
      .withMessage("El nombre debe ser una cadena de texto")
      .notEmpty()
      .withMessage("El nombre es obligatorio"),

    body("quantity")
      .isInt({ min: 1 })
      .withMessage("La cantidad debe ser un entero positivo"),
  ],

  // Comprobar los resultados de la validación
  validateRequest,

  /// Responder correctamente si no existen errores
(_req: Request, res: Response) => {

    res.json({
        message: "Datos válidos"
    });
}
);

// Ruta que permite comprobar varios errores en un mismo campo
app.post(
  "/test/multiple-errors",

  [
    body("name")
      .isLength({ min: 3 })
      .withMessage("El nombre debe tener al menos 3 caracteres")
      .isAlpha()
      .withMessage("El nombre solo puede contener letras"),
  ],

  validateRequest,

  // Responder correctamente si no existen errores
(_req: Request, res: Response) => {

    res.json({
        message: "Datos válidos"
    });
}
);

// Ruta que permite comprobar un mensaje de error que no es un string
app.post(
  "/test/non-string-message",

  [
    body("name").notEmpty().withMessage({
      message: "El nombre es obligatorio",
    }),
  ],

  validateRequest,

  // Responder correctamente si no existen errores
  (_req: Request, res: Response) => {
    res.json({
      message: "Datos válidos",
    });
  },
);

// ---------------------- MIDDLEWARES -------------------- //

// Registrar el middleware real de gestión de errores
app.use(errorHandler);

// ---------------------- TESTS DE VALIDACIÓN DE PETICIONES -------------------- //

describe("Middleware de validación de peticiones", () => {
  it("debe permitir continuar cuando no existen errores de validación", async () => {
    // Realizar una petición con datos válidos
    const response = await request(app).post("/test/validation").send({
      name: "Prueba",
      quantity: 5,
    });

    // Comprobar que la petición se ha procesado correctamente
    expect(response.status).toBe(200);

    // Comprobar que se ha ejecutado el controlador de prueba
    expect(response.body).toEqual({
      message: "Datos válidos",
    });
  });

  it("debe devolver 400 cuando existe un error de validación", async () => {
    // Realizar una petición con un campo incorrecto
    const response = await request(app).post("/test/validation").send({
      name: "",
      quantity: 5,
    });

    // Comprobar el código HTTP de petición incorrecta
    expect(response.status).toBe(400);

    // Comprobar el formato y el mensaje del error
    expect(response.body).toEqual({
      error: "El nombre es obligatorio",
    });
  });

  it("debe agrupar los mensajes de error de varios campos", async () => {
    // Realizar una petición con varios campos incorrectos
    const response = await request(app).post("/test/validation").send({
      name: "",
      quantity: 0,
    });

    // Comprobar que devuelve un error 400
    expect(response.status).toBe(400);

    // Comprobar que los mensajes están separados por punto y coma
    expect(response.body).toEqual({
      error:
        "El nombre es obligatorio; La cantidad debe ser un entero positivo",
    });
  });

  it("debe devolver únicamente el primer error de cada campo", async () => {
    // Realizar una petición que incumple varias validaciones
    // sobre un mismo campo
    const response = await request(app).post("/test/multiple-errors").send({
      name: "1",
    });

    // Comprobar que devuelve un error 400
    expect(response.status).toBe(400);

    // Comprobar que únicamente se devuelve el primer mensaje
    expect(response.body).toEqual({
      error: "El nombre debe tener al menos 3 caracteres",
    });
  });

  it("debe utilizar un mensaje genérico cuando el error no es un string", async () => {
    // Realizar una petición cuyo error de validación
    // contiene un objeto en lugar de una cadena de texto
    const response = await request(app).post("/test/non-string-message").send({
      name: "",
    });

    // Comprobar que devuelve un error 400
    expect(response.status).toBe(400);

    // Comprobar que se utiliza el mensaje genérico
    expect(response.body).toEqual({
      error: "Hay datos que no son válidos",
    });
  });

  // ---------------------- DELEGACIÓN DE LA PETICIÓN -------------------- //

  it("debe ejecutar next una única vez y sin argumentos si no existen errores", () => {
    // Simular una petición de Express sin errores de validación
    const req = {} as Request;

    // Simular una respuesta de Express
    const res = {} as Response;

    // Simular la función next de Express
    const next = vi.fn();

    // Ejecutar directamente el middleware
    validateRequest(req, res, next);

    // Comprobar que next se ha ejecutado una única vez
    expect(next).toHaveBeenCalledTimes(1);

    // Comprobar que no se ha delegado ningún error
    expect(next).toHaveBeenCalledWith();
  });

  it("debe delegar un HttpError y ejecutar next una única vez si existen errores", async () => {
    // Simular una petición de Express con datos incorrectos
    const req = {
      body: {
        name: "",
      },
    } as Request;

    // Simular una respuesta de Express
    const res = {} as Response;

    // Simular la función next de Express
    const next = vi.fn();

    // Ejecutar una validación real sobre la petición
    await body("name")
      .notEmpty()
      .withMessage("El nombre es obligatorio")
      .run(req);

    // Ejecutar directamente el middleware
    validateRequest(req, res, next);

    // Comprobar que next se ha ejecutado una única vez
    expect(next).toHaveBeenCalledTimes(1);

    // Comprobar que se ha delegado un error personalizado
    expect(next).toHaveBeenCalledWith(expect.any(HttpError));

    // Comprobar el mensaje del error delegado
    expect(next.mock.calls[0]?.[0]).toMatchObject({
      message: "El nombre es obligatorio",
    });
  });
});
