import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";

import { findUserAuthDataById } from "../../src/repositories/auth.repository.ts";
import {
    findCarriers,
    findCarrierById,
    updateCarrierVerification
} from "../../src/repositories/carrier.repository.ts";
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
    findCarriers: vi.fn(),
    findCarrierById: vi.fn(),
    updateCarrierVerification: vi.fn()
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

const ADMIN_FORBIDDEN_MSG = "Solo los administradores pueden acceder a la administración de transportistas";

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

const CARLOS_REJECTED: CarrierDTO = {
    id: 6,
    name: "Carlos Ruiz",
    company_name: "Ruiz Logística",
    email: "carlos.ruiz@trackgo.demo",
    verification_status: "rejected",
    verified_by: 1,
    created_at: new Date("2026-12-03T10:00:00.000Z")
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
    verificationStatus: VerificationStatus | null,
    id = 1
) {
    vi.mocked(findUserAuthDataById).mockResolvedValue({
        id,
        role,
        verification_status: verificationStatus
    });
}

function asAdmin(adminId = 1) {
    mockAuthenticatedUser("admin", null, adminId);
    return createTestToken(adminId);
}


// ---------------------- TESTS -------------------- //

describe("API de administración de transportistas (P1-02 y P1-03)", () => {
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
            mockAuthenticatedUser("client", null, 5);

            const res = await request(app)
                .get("/admin/carriers")
                .set("Authorization", "Bearer " + createTestToken(5));

            expect(res.status).toBe(403);
            expect(res.body).toEqual({ error: ADMIN_FORBIDDEN_MSG });
            expect(findCarriers).not.toHaveBeenCalled();
        });

        it("responde 403 si el usuario autenticado es transportista", async () => {
            mockAuthenticatedUser("carrier", "verified", 2);

            const res = await request(app)
                .get("/admin/carriers")
                .set("Authorization", "Bearer " + createTestToken(2));

            expect(res.status).toBe(403);
            expect(res.body).toEqual({ error: ADMIN_FORBIDDEN_MSG });
            expect(findCarriers).not.toHaveBeenCalled();
        });

        it("responde 403 a un cliente aunque el filtro sea inválido, antes de validar", async () => {
            mockAuthenticatedUser("client", null, 5);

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

    describe("PATCH /admin/carriers/:id - permisos", () => {
        it("responde 401 si no hay usuario autenticado", async () => {
            const res = await request(app)
                .patch("/admin/carriers/4")
                .send({ verification_status: "verified" });

            expect(res.status).toBe(401);
            expect(res.body).toEqual({ error: "No estás autenticado" });
            expect(findCarrierById).not.toHaveBeenCalled();
            expect(updateCarrierVerification).not.toHaveBeenCalled();
        });

        it("responde 403 si el usuario autenticado es cliente", async () => {
            mockAuthenticatedUser("client", null, 5);

            const res = await request(app)
                .patch("/admin/carriers/4")
                .set("Authorization", "Bearer " + createTestToken(5))
                .send({ verification_status: "verified" });

            expect(res.status).toBe(403);
            expect(res.body).toEqual({ error: ADMIN_FORBIDDEN_MSG });
            expect(findCarrierById).not.toHaveBeenCalled();
            expect(updateCarrierVerification).not.toHaveBeenCalled();
        });

        it("responde 403 si el usuario autenticado es transportista", async () => {
            mockAuthenticatedUser("carrier", "verified", 2);

            const res = await request(app)
                .patch("/admin/carriers/4")
                .set("Authorization", "Bearer " + createTestToken(2))
                .send({ verification_status: "verified" });

            expect(res.status).toBe(403);
            expect(res.body).toEqual({ error: ADMIN_FORBIDDEN_MSG });
            expect(findCarrierById).not.toHaveBeenCalled();
            expect(updateCarrierVerification).not.toHaveBeenCalled();
        });

        it("responde 403 a un cliente aunque id y estado sean inválidos, antes de validar", async () => {
            mockAuthenticatedUser("client", null, 5);

            const res = await request(app)
                .patch("/admin/carriers/abc")
                .set("Authorization", "Bearer " + createTestToken(5))
                .send({ verification_status: "pending" });

            expect(res.status).toBe(403);
            expect(findCarrierById).not.toHaveBeenCalled();
        });
    });

    describe("PATCH /admin/carriers/:id - aprobación, rechazo e idempotencia", () => {
        it("aprueba un transportista pendiente, guarda verified_by y devuelve 200 sin password_hash", async () => {
            const token = asAdmin(10);
            const verifiedMarta: CarrierDTO = {
                ...MARTA,
                verification_status: "verified",
                verified_by: 10
            };
            vi.mocked(findCarrierById).mockResolvedValueOnce(MARTA);
            vi.mocked(updateCarrierVerification).mockResolvedValueOnce(verifiedMarta);

            const res = await request(app)
                .patch("/admin/carriers/4")
                .set("Authorization", "Bearer " + token)
                .send({ verification_status: "verified" });

            expect(res.status).toBe(200);
            expect(res.body).toEqual({
                data: {
                    ...verifiedMarta,
                    created_at: verifiedMarta.created_at.toISOString()
                }
            });
            expect(res.body.data).not.toHaveProperty("password_hash");
            expect(JSON.stringify(res.body)).not.toContain("password_hash");
            expect(findCarrierById).toHaveBeenCalledWith(4);
            expect(updateCarrierVerification).toHaveBeenCalledWith(4, "verified", 10);
        });

        it("rechaza un transportista pendiente y guarda verified_by con el ID del admin", async () => {
            const token = asAdmin(10);
            const rejectedMarta: CarrierDTO = {
                ...MARTA,
                verification_status: "rejected",
                verified_by: 10
            };
            vi.mocked(findCarrierById).mockResolvedValueOnce(MARTA);
            vi.mocked(updateCarrierVerification).mockResolvedValueOnce(rejectedMarta);

            const res = await request(app)
                .patch("/admin/carriers/4")
                .set("Authorization", "Bearer " + token)
                .send({ verification_status: "rejected" });

            expect(res.status).toBe(200);
            expect(res.body.data.verification_status).toBe("rejected");
            expect(res.body.data.verified_by).toBe(10);
            expect(updateCarrierVerification).toHaveBeenCalledWith(4, "rejected", 10);
        });

        it("permite pasar de verified a rejected", async () => {
            const token = asAdmin(9);
            const rejectedLaura: CarrierDTO = {
                ...LAURA,
                verification_status: "rejected",
                verified_by: 9
            };
            vi.mocked(findCarrierById).mockResolvedValueOnce(LAURA);
            vi.mocked(updateCarrierVerification).mockResolvedValueOnce(rejectedLaura);

            const res = await request(app)
                .patch("/admin/carriers/2")
                .set("Authorization", "Bearer " + token)
                .send({ verification_status: "rejected" });

            expect(res.status).toBe(200);
            expect(res.body.data.verification_status).toBe("rejected");
            expect(res.body.data.verified_by).toBe(9);
            expect(updateCarrierVerification).toHaveBeenCalledWith(2, "rejected", 9);
        });

        it("permite pasar de rejected a verified", async () => {
            const token = asAdmin(9);
            const verifiedCarlos: CarrierDTO = {
                ...CARLOS_REJECTED,
                verification_status: "verified",
                verified_by: 9
            };
            vi.mocked(findCarrierById).mockResolvedValueOnce(CARLOS_REJECTED);
            vi.mocked(updateCarrierVerification).mockResolvedValueOnce(verifiedCarlos);

            const res = await request(app)
                .patch("/admin/carriers/6")
                .set("Authorization", "Bearer " + token)
                .send({ verification_status: "verified" });

            expect(res.status).toBe(200);
            expect(res.body.data.verification_status).toBe("verified");
            expect(res.body.data.verified_by).toBe(9);
            expect(updateCarrierVerification).toHaveBeenCalledWith(6, "verified", 9);
        });

        it("responde 200 sin modificar datos ni verified_by si ya está en el estado solicitado", async () => {
            const token = asAdmin(99);
            vi.mocked(findCarrierById).mockResolvedValueOnce(LAURA);

            const res = await request(app)
                .patch("/admin/carriers/2")
                .set("Authorization", "Bearer " + token)
                .send({ verification_status: "verified" });

            expect(res.status).toBe(200);
            expect(res.body).toEqual({
                data: {
                    ...LAURA,
                    created_at: LAURA.created_at.toISOString()
                }
            });
            expect(res.body.data.verified_by).toBe(1);
            expect(updateCarrierVerification).not.toHaveBeenCalled();
        });

        it("acepta también el token enviado en la cookie", async () => {
            const token = asAdmin(1);
            const verifiedMarta: CarrierDTO = {
                ...MARTA,
                verification_status: "verified",
                verified_by: 1
            };
            vi.mocked(findCarrierById).mockResolvedValueOnce(MARTA);
            vi.mocked(updateCarrierVerification).mockResolvedValueOnce(verifiedMarta);

            const res = await request(app)
                .patch("/admin/carriers/4")
                .set("Cookie", ["token=" + token])
                .send({ verification_status: "verified" });

            expect(res.status).toBe(200);
            expect(res.body.data.verification_status).toBe("verified");
        });
    });

    describe("PATCH /admin/carriers/:id - errores 404 y validación 400", () => {
        it("responde 404 si el usuario no existe o no tiene rol carrier", async () => {
            const token = asAdmin();
            vi.mocked(findCarrierById).mockResolvedValueOnce(null);

            const res = await request(app)
                .patch("/admin/carriers/999")
                .set("Authorization", "Bearer " + token)
                .send({ verification_status: "verified" });

            expect(res.status).toBe(404);
            expect(res.body).toEqual({ error: "Transportista no encontrado" });
            expect(updateCarrierVerification).not.toHaveBeenCalled();
        });

        it("responde 400 si el id no es un entero positivo", async () => {
            const token = asAdmin();

            for (const badId of ["0", "-3", "abc", "1.5"]) {
                const res = await request(app)
                    .patch("/admin/carriers/" + badId)
                    .set("Authorization", "Bearer " + token)
                    .send({ verification_status: "verified" });

                expect(res.status).toBe(400);
                expect(res.body).toEqual({
                    error: "El identificador del transportista debe ser un número entero positivo"
                });
            }
            expect(findCarrierById).not.toHaveBeenCalled();
        });

        it("responde 400 si verification_status es pending", async () => {
            const token = asAdmin();

            const res = await request(app)
                .patch("/admin/carriers/4")
                .set("Authorization", "Bearer " + token)
                .send({ verification_status: "pending" });

            expect(res.status).toBe(400);
            expect(res.body).toEqual({
                error: "El campo 'verification_status' debe ser verified o rejected"
            });
            expect(findCarrierById).not.toHaveBeenCalled();
        });

        it("responde 400 si verification_status es inválido, no es texto o falta", async () => {
            const token = asAdmin();

            const resMissing = await request(app)
                .patch("/admin/carriers/4")
                .set("Authorization", "Bearer " + token)
                .send({});
            expect(resMissing.status).toBe(400);
            expect(resMissing.body).toEqual({
                error: "El campo 'verification_status' es obligatorio"
            });

            const resNumber = await request(app)
                .patch("/admin/carriers/4")
                .set("Authorization", "Bearer " + token)
                .send({ verification_status: 123 });
            expect(resNumber.status).toBe(400);
            expect(resNumber.body).toEqual({
                error: "El campo 'verification_status' debe ser una cadena de texto"
            });

            const resOther = await request(app)
                .patch("/admin/carriers/4")
                .set("Authorization", "Bearer " + token)
                .send({ verification_status: "approved" });
            expect(resOther.status).toBe(400);
            expect(resOther.body).toEqual({
                error: "El campo 'verification_status' debe ser verified o rejected"
            });

            expect(findCarrierById).not.toHaveBeenCalled();
        });
    });
});
