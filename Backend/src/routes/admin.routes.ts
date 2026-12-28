import { Router } from "express";
import { listCarriersController, requireAdmin } from "../controllers/carrier.controller.ts";
import { listCarriersValidator } from "../validators/carrier.validator.ts";
import { validateRequest } from "../middlewares/validation.middleware.ts";
import isAuthenticated from "../middlewares/isAuthenticated.middleware.ts";


// ---------------------- RUTAS DE ADMINISTRACIÓN -------------------- //

const adminRouter = Router();

/**
 * @openapi
 * /admin/carriers:
 *   get:
 *     tags:
 *       - Admin
 *     summary: Listar transportistas y su estado de verificación
 *     description: >
 *       Devuelve los usuarios con rol transportista (carrier) junto con su estado de verificación.
 *       Solo puede acceder un usuario autenticado con rol admin.
 *       Permite filtrar por estado de verificación. La respuesta nunca incluye password_hash.
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     parameters:
 *       - in: query
 *         name: verification_status
 *         schema:
 *           type: string
 *           enum: [pending, verified, rejected]
 *         description: Filtra los transportistas por su estado de verificación.
 *     responses:
 *       200:
 *         description: Lista de transportistas.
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
 *                       name:
 *                         type: string
 *                       company_name:
 *                         type: string
 *                         nullable: true
 *                       email:
 *                         type: string
 *                       verification_status:
 *                         type: string
 *                         enum: [pending, verified, rejected]
 *                         nullable: true
 *                       verified_by:
 *                         type: integer
 *                         nullable: true
 *                       created_at:
 *                         type: string
 *                         format: date-time
 *                 count:
 *                   type: integer
 *       400:
 *         description: Filtro de estado de verificación inválido.
 *       401:
 *         description: Usuario no autenticado.
 *       403:
 *         description: El usuario autenticado no tiene rol admin.
 *       500:
 *         description: Error interno del servidor.
 */
adminRouter.get("/carriers", isAuthenticated, requireAdmin, listCarriersValidator, validateRequest, listCarriersController); // Listar transportistas (solo admin)


export default adminRouter;
