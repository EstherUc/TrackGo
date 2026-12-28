import { Router } from "express";
import { getLocationById, searchLocations } from "../controllers/location.controller.ts";
import { validateRequest } from "../middlewares/validation.middleware.ts";
import {
    locationIdValidator,
    searchLocationsValidator
} from "../validators/location.validator.ts";

const locationRouter = Router();

/**
 * @openapi
 * /locations:
 *   get:
 *     tags:
 *       - Locations
 *     summary: Buscar municipios por texto libre, nombre y/o provincia
 *     description: >
 *       Busca municipios del catálogo oficial del INE de forma insensible a mayúsculas y tildes.
 *       Soporta búsqueda libre (`search`, que coincide en nombre o provincia) y filtros
 *       específicos (`name`, `province`). Pensado para autocompletado y selección de origen/destino.
 *     parameters:
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *           maxLength: 150
 *         description: Texto libre a buscar en el nombre del municipio o en la provincia.
 *       - in: query
 *         name: name
 *         schema:
 *           type: string
 *           maxLength: 150
 *         description: Texto a buscar en el nombre del municipio.
 *       - in: query
 *         name: province
 *         schema:
 *           type: string
 *           maxLength: 100
 *         description: Texto a buscar en la provincia.
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 20
 *         description: Número máximo de municipios a devolver.
 *     responses:
 *       200:
 *         description: Lista de municipios encontrados.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: integer
 *                       ine_code:
 *                         type: string
 *                       name:
 *                         type: string
 *                       province:
 *                         type: string
 *                       latitude:
 *                         type: number
 *                       longitude:
 *                         type: number
 *                 count:
 *                   type: integer
 *       400:
 *         description: Parámetros de búsqueda inválidos.
 *       500:
 *         description: Error interno del servidor.
 */
locationRouter.get("/", searchLocationsValidator, validateRequest, searchLocations);

/**
 * @openapi
 * /locations/{id}:
 *   get:
 *     tags:
 *       - Locations
 *     summary: Obtener un municipio por ID
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Identificador interno del municipio.
 *     responses:
 *       200:
 *         description: Municipio encontrado.
 *       400:
 *         description: Identificador inválido.
 *       404:
 *         description: Municipio no encontrado.
 *       500:
 *         description: Error interno del servidor.
 */
locationRouter.get("/:id", locationIdValidator, validateRequest, getLocationById);

export default locationRouter;
