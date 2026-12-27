import { Router } from "express";
import authApiController from "../controllers/auth.controller.ts";

import { registerValidator, loginValidator } from "../validators/auth.validators.ts";
import { validateRequest } from "../middlewares/validation.middleware.ts";
import isAuthenticated from "../middlewares/isAuthenticated.middleware.ts";
import authorizeRole from "../middlewares/authorizeRole.middleware.ts";
import requireVerification from "../middlewares/requireVerification.middleware.ts";
const AuthRouter = Router();

AuthRouter.get("/test-auth", isAuthenticated,authorizeRole("carrier"),requireVerification, (req, res) => {
    res.json({
        ok: true,
        user: req.user
    });
});
/**
 * @openapi
 * /auth/register:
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
AuthRouter.post("/register", registerValidator, validateRequest, authApiController.registerUser);

/**
 * @openapi
 * /auth/login:
 *   post:
 *     summary: Iniciar sesión
 *     tags:
 *       - Auth
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *                 example: juan@email.com
 *               password:
 *                 type: string
 *                 example: Password123
 *     responses:
 *       200:
 *         description: Inicio de sesión correcto. El token se guarda en una cookie.
 *       400:
 *         description: Email o contraseña ausentes
 *       401:
 *         description: Credenciales incorrectas
 *       500:
 *         description: Error interno del servidor
 */
AuthRouter.post("/login", loginValidator, validateRequest, authApiController.loginUser);

/**
 * @openapi
 * /auth/logout:
 *   post:
 *     summary: Cerrar sesión
 *     tags:
 *       - Auth
 *     responses:
 *       200:
 *         description: Sesión cerrada correctamente. Se elimina la cookie de autenticación.
 *       500:
 *         description: Error interno del servidor
 */
AuthRouter.post("/logout", authApiController.logout);

/**
 * @openapi
 * /auth/me:
 *   get:
 *     summary: Obtener los datos del usuario autenticado
 *     tags:
 *       - Auth
 *     security:
 *       - cookieAuth: []
 *     responses:
 *       200:
 *         description: Datos del usuario obtenidos correctamente
 *       401:
 *         description: No autenticado o token inválido
 *       404:
 *         description: El usuario ya no existe
 *       500:
 *         description: Error interno del servidor
 */
AuthRouter.get("/me", isAuthenticated, authApiController.me);

export default AuthRouter;