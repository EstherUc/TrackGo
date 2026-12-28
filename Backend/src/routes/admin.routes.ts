import { Router } from "express";
import {
    listCarriersController,
    requireAdmin,
    updateCarrierVerificationController
} from "../controllers/carrier.controller.ts";
import {
    listCarriersValidator,
    updateCarrierVerificationValidator
} from "../validators/carrier.validator.ts";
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

/**
 * @openapi
 * /admin/carriers/{id}:
 *   patch:
 *     tags:
 *       - Admin
 *     summary: Verificar o rechazar un transportista
 *     description: >
 *       Actualiza el estado de verificación de un usuario con rol transportista (carrier)
 *       a verified o rejected y registra en verified_by el identificador del administrador.
 *       Si el transportista ya se encuentra en el estado solicitado, responde 200 sin modificar datos.
 *       Solo puede acceder un usuario autenticado con rol admin. La respuesta nunca incluye password_hash.
 *     security:
 *       - bearerAuth: []
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *         description: Identificador interno del transportista.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - verification_status
 *             properties:
 *               verification_status:
 *                 type: string
 *                 enum: [verified, rejected]
 *                 description: Nuevo estado de verificación del transportista.
 *     responses:
 *       200:
 *         description: Transportista actualizado (o sin cambios si ya estaba en ese estado).
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: integer
 *                     name:
 *                       type: string
 *                     company_name:
 *                       type: string
 *                       nullable: true
 *                     email:
 *                       type: string
 *                     verification_status:
 *                       type: string
 *                       enum: [pending, verified, rejected]
 *                       nullable: true
 *                     verified_by:
 *                       type: integer
 *                       nullable: true
 *                     created_at:
 *                       type: string
 *                       format: date-time
 *       400:
 *         description: Identificador de transportista o estado de verificación inválido.
 *       401:
 *         description: Usuario no autenticado.
 *       403:
 *         description: El usuario autenticado no tiene rol admin.
 *       404:
 *         description: Transportista no encontrado.
 *       500:
 *         description: Error interno del servidor.
 */
adminRouter.patch("/carriers/:id", isAuthenticated, requireAdmin, updateCarrierVerificationValidator, validateRequest, updateCarrierVerificationController); // Verificar o rechazar transportista (solo admin)


export default adminRouter;
