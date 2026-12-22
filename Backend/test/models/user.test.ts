import { describe, it, expect } from "vitest";
import User from "../../src/models/user.model.ts";


// Datos válidos de un usuario para las pruebas
const validUser = {
    name: "Usuario de prueba",
    company_name: "Empresa de prueba",
    email: "prueba@example.com",
    password_hash: "hash-de-prueba",
    role: "client" as const,
    verification_status: null,
    verified_by: null,
    created_at: new Date()
};


// ---------------------- TESTS DEL MODELO USER ---------------------- //

describe("Modelo User", () => {

    // Comprobar que un usuario válido supera las validaciones
    it("debe aceptar un usuario con datos válidos", async () => {
        const user = User.build(validUser);

        await expect(user.validate()).resolves.toBeDefined();
    });


    // Comprobar la normalización del nombre
    it("debe eliminar los espacios de los extremos del nombre", () => {
        const user = User.build({
            ...validUser,
            name: "   Usuario de prueba   "
        });

        expect(user.name).toBe("Usuario de prueba");
    });


    // Comprobar la normalización del email
    it("debe normalizar el email eliminando espacios y usando minúsculas", () => {
        const user = User.build({
            ...validUser,
            email: "   PRUEBA@EXAMPLE.COM   "
        });

        expect(user.email).toBe("prueba@example.com");
    });


    // Comprobar las validaciones del nombre
    it.each([
        ["", "El nombre no puede estar vacío"],
        ["Al", "El nombre debe tener entre 3 y 100 caracteres"],
        ["A".repeat(101), "El nombre debe tener entre 3 y 100 caracteres"]
    ])("debe rechazar un nombre inválido: %s", async (name, message) => {

        const user = User.build({
            ...validUser,
            name
        });

        await expect(user.validate()).rejects.toThrow(message);
    });


    // Comprobar el formato del email
    it("debe rechazar un email con formato inválido", async () => {
        const user = User.build({
            ...validUser,
            email: "correo-invalido"
        });

        await expect(user.validate()).rejects.toThrow(
            "El formato del email no es válido"
        );
    });


    // Comprobar que el email no puede estar vacío
    it("debe rechazar un email vacío", async () => {
        const user = User.build({
            ...validUser,
            email: ""
        });

        await expect(user.validate()).rejects.toThrow(
            "El email no puede estar vacío"
        );
    });


    // Comprobar que el hash de la contraseña no puede estar vacío
    it("debe rechazar un hash vacío", async () => {
        const user = User.build({
            ...validUser,
            password_hash: ""
        });

        await expect(user.validate()).rejects.toThrow(
            "El hash no puede estar vacío"
        );
    });

});