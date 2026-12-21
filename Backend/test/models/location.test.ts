import { describe, it, expect } from "vitest";
import Location from "../../src/models/location.model.ts";

// Datos válidos de un municipio para las pruebas
const validLocation = {
    ine_code: "01059",
    name: "Vitoria-Gasteiz",
    province: "Araba/Álava",
    latitude: 42.8467,
    longitude: -2.6716
};



// ---------------------- TESTS DEL MODELO LOCATION ---------------------- //


describe("Modelo Location", () => {

    // Comprobar que un municipio válido supera las validaciones
    it("debe aceptar un municipio con datos válidos", async () => {
        const location = Location.build(validLocation);

        await expect(location.validate()).resolves.toBeDefined();
    });


    // Comprobar que el código INE conserva los ceros iniciales
    it("debe conservar los ceros iniciales del código INE", () => {
        const location = Location.build(validLocation);

        expect(location.ine_code).toBe("01059");
    });


    // Comprobar que todos los campos obligatorios rechazan null
    it.each([
        "ine_code",
        "name",
        "province",
        "latitude",
        "longitude"
    ] as const)("debe rechazar el campo obligatorio %s si es null", async (field) => {

        const location = Location.build(validLocation);

        // Introducimos intencionadamente un valor no permitido por TypeScript
        location.setDataValue(field, null as never);

        await expect(location.validate()).rejects.toMatchObject({
            errors: expect.arrayContaining([
                expect.objectContaining({
                    path: field
                })
            ])
        });
    });

});