import { Router } from "express";
import { searchTripsController } from "../controllers/trip-search.controller.ts";
import { tripSearchValidator } from "../validators/trip-search.validator.ts";
import { validateRequest } from "../middlewares/validation.middleware.ts";


// ---------------------- BÚSQUEDA PÚBLICA DE VIAJES -------------------- //

const tripSearchRouter = Router();

/**
 * @openapi
 * /trips:
 *   get:
 *     tags:
 *       - Trips
 *     summary: Buscar viajes publicados y futuros
 *     description: >
 *       Búsqueda pública (sin autenticación) de viajes publicados cuya salida todavía no ha llegado,
 *       aunque el transportista no haya cambiado el estado. Todos los filtros son opcionales.
 *       Los resultados se ordenan por la salida más próxima (desempate por id) y se paginan en el backend.
 *       No devuelve datos privados del transportista.
 *     parameters:
 *       - in: query
 *         name: origin_id
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: ID del municipio exacto de origen.
 *       - in: query
 *         name: destination_id
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: ID del municipio exacto de destino.
 *       - in: query
 *         name: departure_from
 *         schema:
 *           type: string
 *           format: date-time
 *         description: Fecha y hora mínima de salida (incluida), en ISO 8601 con zona horaria.
 *       - in: query
 *         name: departure_to
 *         schema:
 *           type: string
 *           format: date-time
 *         description: Fecha y hora máxima de salida (incluida), en ISO 8601 con zona horaria.
 *       - in: query
 *         name: min_volume_l
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Volumen mínimo disponible en litros. Solo se devuelven viajes cuya capacidad en litros menos el volumen comprometido sea mayor o igual.
 *       - in: query
 *         name: min_weight_g
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Peso mínimo disponible en gramos. Solo se devuelven viajes cuya capacidad en gramos menos el peso comprometido sea mayor o igual.
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Número de página solicitada.
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 20
 *         description: Número de resultados por página.
 *     responses:
 *       200:
 *         description: Lista paginada de viajes. Sin coincidencias devuelve una lista vacía.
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
 *                       pickup_point:
 *                         type: string
 *                       delivery_point:
 *                         type: string
 *                       departure_at:
 *                         type: string
 *                         format: date-time
 *                       arrival_at:
 *                         type: string
 *                         format: date-time
 *                       capacity_l:
 *                         type: integer
 *                       capacity_g:
 *                         type: integer
 *                       price_per_m3_cents:
 *                         type: integer
 *                       min_price_cents:
 *                         type: integer
 *                       status:
 *                         type: string
 *                         example: published
 *                       origin:
 *                         type: object
 *                         properties:
 *                           id:
 *                             type: integer
 *                           name:
 *                             type: string
 *                           province:
 *                             type: string
 *                       destination:
 *                         type: object
 *                         properties:
 *                           id:
 *                             type: integer
 *                           name:
 *                             type: string
 *                           province:
 *                             type: string
 *                       carrier:
 *                         type: object
 *                         properties:
 *                           id:
 *                             type: integer
 *                           name:
 *                             type: string
 *                           company_name:
 *                             type: string
 *                             nullable: true
 *                 pagination:
 *                   type: object
 *                   properties:
 *                     page:
 *                       type: integer
 *                     limit:
 *                       type: integer
 *                     total:
 *                       type: integer
 *                     total_pages:
 *                       type: integer
 *       400:
 *         description: Parámetros de consulta no válidos o fecha inicial posterior a la fecha final.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 */
tripSearchRouter.get("/", tripSearchValidator, validateRequest, searchTripsController); // Buscar viajes publicados y futuros


export default tripSearchRouter;
