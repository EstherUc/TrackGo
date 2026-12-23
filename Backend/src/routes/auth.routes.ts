import { Router } from "express";
import authApiController from "../controllers/auth.controller.ts";
const AuthRouter = Router();
/**
 * @openapi
 * /api/auth/register:
 *   post:
 *     tags:
 *       - Auth
 *     summary: Registrar un usuario
 *     description: Registra un nuevo cliente o transportista en TrackGo. Los transportistas quedan pendientes de verificación por un administrador.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - company_name
 *               - email
 *               - password
 *               - role
 *             properties:
 *               name:
 *                 type: string
 *                 example: Juan Pérez
 *               company_name:
 *                 type: string
 *                 example: Transportes Pérez
 *               email:
 *                 type: string
 *                 format: email
 *                 example: juan@email.com
 *               password:
 *                 type: string
 *                 format: password
 *                 example: Password123
 *               role:
 *                 type: string
 *                 enum:
 *                   - client
 *                   - carrier
 *                 example: carrier
 *     responses:
 *       201:
 *         description: Usuario registrado correctamente.
 *       400:
 *         description: Todos los campos son obligatorios o los datos no son válidos.
 *       409:
 *         description: El email ya está registrado.
 */
AuthRouter.post("/register", authApiController.registerUser);

export default AuthRouter;