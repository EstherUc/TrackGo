import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";

import { findUserAuthDataById } from "../../src/repositories/auth.repository.ts";
import { findCarriers } from "../../src/repositories/carrier.repository.ts";
import type { UserRole, VerificationStatus } from "../../src/models/user.model.ts";
import type { CarrierDTO } from "../../src/types/carrier.types.ts";
import { env } from "../../src/config/env.ts";


// ---------------------- MOCKS -------------------- //

// Simular la consulta del middleware de autenticación
vi.mock("../../src/repositories/auth.repository.ts", () => ({
    findUserAuthDataById: vi.fn()
}));

// Simular las consultas del repositorio de transportistas
vi.mock("../../src/repositories/carrier.repository.ts", () => ({
    findCarriers: vi.fn()
}));


const { default: router } = await import("../../src/routes/router.ts");
const { errorHandler } = await import("../../src/middlewares/error.middleware.ts");


// ---------------------- APLICACIÓN DE PRUEBA -------------------- //

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use("/", router);
app.use(errorHandler);


// ---------------------- DATOS DE PRUEBA -------------------- //

const LAURA: CarrierDTO = {
    id: 2,
    name: "Laura Martín",
    company_name: "Transportes Martín",
    email: "laura.martin@trackgo.demo",
    verification_status: "verified",
    verified_by: 1,
    created_at: new Date("2026-12-01T10:00:00.000Z")
};

const MARTA: CarrierDTO = {
    id: 4,
    name: "Marta López",
    company_name: "Marta López",
    email: "marta.lopez@trackgo.demo",
    verification_status: "pending",
    verified_by: null,
    created_at: new Date("2026-12-02T10:00:00.000Z")
};


// ---------------------- FUNCIONES AUXILIARES -------------------- //

// Generar un token válido con la misma estructura que utiliza Auth
function createTestToken(userId: number) {
    return jwt.sign(
        { _id: userId.toString() },
        env.JWT_SECRET,
        { expiresIn: "1h" }
    );
}

// Simular el usuario que devuelve el middleware de autenticación
function mockAuthenticatedUser(
    role: UserRole,
    verificationStatus: VerificationStatus | null
) {
    vi.mocked(findUserAuthDataById).mockResolvedValue({
        id: 1,
        role,
        verification_status: verificationStatus
    });
}

function asAdmin() {
    mockAuthenticatedUser("admin", null);
    return createTestToken(1);
}


// ---------------------- TESTS -------------------- //

describe("API de administración de transportistas (P1-02)", () => {
    beforeEach(() => {
        vi.resetAllMocks();
    });

    describe("GET /admin/carriers - permisos", () => {
        it("responde 401 si no hay usuario autenticado", async () => {
            const res = await request(app).get("/admin/carriers");

            expect(res.status).toBe(401);
            expect(res.body).toEqual({ error: "No estás autenticado" });
            expect(findCarriers).not.toHaveBeenCalled();
        });

        it("responde 403 si el usuario autenticado es cliente", async () => {
            mockAuthenticatedUser("client", null);

            const res = await request(app)
                .get("/admin/carriers")
                .set("Authorization", "Bearer " + createTestToken(5));

            expect(res.status).toBe(403);
            expect(res.body).toEqual({
                error: "Solo los administradores pueden consultar el listado de transportistas"
            });
            expect(findCarriers).not.toHaveBeenCalled();
        });

        it("responde 403 si el usuario autenticado es transportista", async () => {
            mockAuthenticatedUser("carrier", "verified");

            const res = await request(app)
                .get("/admin/carriers")
                .set("Authorization", "Bearer " + createTestToken(2));

            expect(res.status).toBe(403);
            expect(res.body).toEqual({
                error: "Solo los administradores pueden consultar el listado de transportistas"
            });
            expect(findCarriers).not.toHaveBeenCalled();
        });

        it("responde 403 a un cliente aunque el filtro sea inválido, antes de validar", async () => {
            mockAuthenticatedUser("client", null);

            const res = await request(app)
                .get("/admin/carriers")
                .query({ verification_status: "otro" })
                .set("Authorization", "Bearer " + createTestToken(5));

            expect(res.status).toBe(403);
            expect(findCarriers).not.toHaveBeenCalled();
        });
    });

    describe("GET /admin/carriers - listado", () => {
        it("devuelve todos los transportistas con su estado de verificación si es admin", async () => {
            const token = asAdmin();
            vi.mocked(findCarriers).mockResolvedValueOnce([LAURA, MARTA]);

            const res = await request(app)
                .get("/admin/carriers")
                .set("Authorization", "Bearer " + token);

            expect(res.status).toBe(200);
            expect(res.body).toEqual({
                data: [
                    { ...LAURA, created_at: LAURA.created_at.toISOString() },
                    { ...MARTA, created_at: MARTA.created_at.toISOString() }
                ],
                count: 2
            });
            expect(findCarriers).toHaveBeenCalledWith({ verification_status: undefined });
        });

        it("acepta también el token enviado en la cookie", async () => {
            const token = asAdmin();
            vi.mocked(findCarriers).mockResolvedValueOnce([LAURA]);

            const res = await request(app)
                .get("/admin/carriers")
                .set("Cookie", ["token=" + token]);

            expect(res.status).toBe(200);
            expect(res.body.count).toBe(1);
        });

        it("filtra por estado de verificación", async () => {
            const token = asAdmin();
            vi.mocked(findCarriers).mockResolvedValueOnce([MARTA]);

            const res = await request(app)
                .get("/admin/carriers")
                .query({ verification_status: "pending" })
                .set("Authorization", "Bearer " + token);

            expect(res.status).toBe(200);
            expect(res.body.count).toBe(1);
            expect(res.body.data[0].verification_status).toBe("pending");
            expect(findCarriers).toHaveBeenCalledWith({ verification_status: "pending" });
        });

        it("devuelve una lista vacía si no hay transportistas", async () => {
            const token = asAdmin();
            vi.mocked(findCarriers).mockResolvedValueOnce([]);

            const res = await request(app)
                .get("/admin/carriers")
                .set("Authorization", "Bearer " + token);

            expect(res.status).toBe(200);
            expect(res.body).toEqual({ data: [], count: 0 });
        });

        it("no expone password_hash en la respuesta", async () => {
            const token = asAdmin();
            vi.mocked(findCarriers).mockResolvedValueOnce([LAURA, MARTA]);

            const res = await request(app)
                .get("/admin/carriers")
                .set("Authorization", "Bearer " + token);

            expect(res.status).toBe(200);
            expect(JSON.stringify(res.body)).not.toContain("password_hash");
            for (const carrier of res.body.data) {
                expect(carrier).not.toHaveProperty("password_hash");
            }
        });
    });

    describe("GET /admin/carriers - validación", () => {
        it("responde 400 con formato { error } si el estado no es válido", async () => {
            const token = asAdmin();

            const res = await request(app)
                .get("/admin/carriers")
                .query({ verification_status: "otro" })
                .set("Authorization", "Bearer " + token);

            expect(res.status).toBe(400);
            expect(res.body).toEqual({
                error: "El parámetro 'verification_status' debe ser pending, verified o rejected"
            });
            expect(findCarriers).not.toHaveBeenCalled();
        });

        it("responde 400 si el estado llega vacío", async () => {
            const token = asAdmin();

            const res = await request(app)
                .get("/admin/carriers")
                .query({ verification_status: "" })
                .set("Authorization", "Bearer " + token);

            expect(res.status).toBe(400);
            expect(res.body).toHaveProperty("error");
            expect(findCarriers).not.toHaveBeenCalled();
        });
    });
});
