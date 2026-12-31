import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";

import connection from "../../src/config/db.ts";

import { User, Location, Trip, Booking } from "../../src/models/models.ts";

import type { BookingStatus } from "../../src/models/booking.model.ts";
import type { CreateTripBody } from "../../src/types/trip.types.ts";

import { publishTrip, cancelTrip } from "../../src/services/trip.service.ts";

import { confirm } from "../../src/services/booking.service.ts";

// ---------------------- DATOS DE PRUEBA -------------------- //

// Crear los datos necesarios para probar la cancelación
async function createCancellationFixture() {
  return await connection.transaction(async (transaction) => {
    // Obtener los municipios mediante sus códigos INE
    const origin = await Location.findOne({
      where: { ine_code: "48020" },
      transaction,
    });

    const destination = await Location.findOne({
      where: { ine_code: "28079" },
      transaction,
    });

    if (!origin || !destination) {
      throw new Error("No se encuentran los municipios de prueba");
    }

    // Crear un administrador de prueba
    const admin = await User.create(
      {
        name: "Administrador de prueba",
        email: `test-admin-${randomUUID()}@example.com`,
        password_hash: "hash-de-prueba",
        company_name: null,
        role: "admin",
        verification_status: null,
        verified_by: null,
      },
      { transaction },
    );

    // Crear un transportista verificado
    const carrier = await User.create(
      {
        name: "Transportista de prueba",
        email: `test-carrier-${randomUUID()}@example.com`,
        password_hash: "hash-de-prueba",
        company_name: "Transportes de prueba",
        role: "carrier",
        verification_status: "verified",
        verified_by: admin.id,
      },
      { transaction },
    );

    // Crear un cliente de prueba
    const client = await User.create(
      {
        name: "Cliente de prueba",
        email: `test-client-${randomUUID()}@example.com`,
        password_hash: "hash-de-prueba",
        company_name: "Cliente de prueba",
        role: "client",
        verification_status: null,
        verified_by: null,
      },
      { transaction },
    );

    // Preparar los datos del viaje
    const now = Date.now();

    const body: CreateTripBody = {
      origin_id: origin.id,
      destination_id: destination.id,
      pickup_point: "Almacén de prueba de Bilbao",
      delivery_point: "Almacén de prueba de Madrid",
      departure_at: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
      arrival_at: new Date(now + 48 * 60 * 60 * 1000).toISOString(),
      capacity_l: 2500,
      capacity_g: 1200000,
      price_per_m3_cents: 3500,
      min_price_cents: 1500,
    };

    // Publicar el viaje mediante el servicio real
    const trip = await publishTrip(body, carrier.id, transaction);

    // Crear otro viaje para comprobar que la cancelación
    // no afecta a reservas pertenecientes a otros viajes
    const anotherTrip = await publishTrip(
      {
        ...body,
        departure_at: new Date(now + 72 * 60 * 60 * 1000).toISOString(),
        arrival_at: new Date(now + 96 * 60 * 60 * 1000).toISOString(),
      },
      carrier.id,
      transaction,
    );

    return {
      admin,
      carrier,
      client,
      trip,
      anotherTrip,
    };
  });
}

// ---------------------- FUNCIONES AUXILIARES -------------------- //

// Tipo correspondiente a los datos de prueba
type CancellationFixture = Awaited<
  ReturnType<typeof createCancellationFixture>
>;

// Crear una reserva de prueba directamente en PostgreSQL
async function createTestBooking(
  fixture: CancellationFixture,
  status: BookingStatus = "pending",
  tripId: number = fixture.trip.id,
) {
  return await Booking.create({
    trip_id: tripId,
    client_id: fixture.client.id,
    cargo_description: "Mercancía de prueba",
    volume_l: 500,
    weight_g: 200000,
    total_price_cents: 3000,
    status,
  });
}

// Eliminar únicamente los datos creados durante la prueba
async function removeCancellationFixture(fixture: CancellationFixture) {
  await connection.transaction(async (transaction) => {
    const tripIds = [fixture.trip.id, fixture.anotherTrip.id];

    // Eliminar primero las reservas por las claves foráneas
    await Booking.destroy({
      where: { trip_id: tripIds },
      transaction,
    });

    // Eliminar los viajes de prueba
    await Trip.destroy({
      where: { id: tripIds },
      transaction,
    });

    // Eliminar el transportista
    await User.destroy({
      where: { id: fixture.carrier.id },
      transaction,
    });

    // Eliminar el cliente
    await User.destroy({
      where: { id: fixture.client.id },
      transaction,
    });

    // Eliminar el administrador después del transportista
    await User.destroy({
      where: { id: fixture.admin.id },
      transaction,
    });
  });
}

// Ejecutar una prueba con datos independientes
async function withCancellationFixture(
  callback: (fixture: CancellationFixture) => Promise<void>,
) {
  // Crear y confirmar los datos de prueba
  const fixture = await createCancellationFixture();

  try {
    await callback(fixture);
  } finally {
    // Eliminar los datos incluso si falla alguna comprobación
    await removeCancellationFixture(fixture);
  }
}

// ---------------------- TESTS DE INTEGRACIÓN -------------------- //

describe("Integración de cancelación de viajes con PostgreSQL", () => {
  const cancelDescription = "Avería en el vehículo";

  beforeAll(async () => {
    await connection.authenticate();
  });

  afterAll(async () => {
    await connection.close();
  });

  // ---------------------- CANCELACIÓN CORRECTA -------------------- //

  it("debe cancelar un viaje sin reservas y guardar el cambio en PostgreSQL", async () => {
    await withCancellationFixture(async ({ trip, carrier }) => {
      // Cancelar el viaje enviando un motivo con espacios exteriores
      const result = await cancelTrip(
        trip.id,
        carrier.id,
        `  ${cancelDescription}  `,
      );

      // Consultar el viaje después de finalizar la transacción
      const storedTrip = await Trip.findByPk(trip.id);

      expect(result.status).toBe("cancelled");
      expect(storedTrip?.status).toBe("cancelled");

      // Comprobar que el motivo se ha normalizado y almacenado
      expect(result.cancel_description).toBe(cancelDescription);
      expect(storedTrip?.cancel_description).toBe(cancelDescription);

      // Comprobar que se conserva el propietario
      expect(storedTrip?.carrier_id).toBe(carrier.id);
    });
  });

  it("debe rechazar las reservas pendientes y confirmadas sin modificar otras reservas", async () => {
    await withCancellationFixture(async (fixture) => {
      const { trip, carrier, anotherTrip } = fixture;

      // Crear reservas en diferentes estados
      const pendingBooking = await createTestBooking(fixture, "pending");

      const confirmedBooking = await createTestBooking(fixture, "confirmed");

      const rejectedBooking = await createTestBooking(fixture, "rejected");

      const cancelledBooking = await createTestBooking(fixture, "cancelled");

      // Crear una reserva perteneciente a otro viaje
      const anotherBooking = await createTestBooking(
        fixture,
        "pending",
        anotherTrip.id,
      );

      // Cancelar el viaje
      await cancelTrip(trip.id, carrier.id, cancelDescription);

      // Comprobar los estados almacenados en PostgreSQL
      await trip.reload();
      await pendingBooking.reload();
      await confirmedBooking.reload();
      await rejectedBooking.reload();
      await cancelledBooking.reload();
      await anotherBooking.reload();
      await anotherTrip.reload();

      // Comprobar que se ha cancelado el viaje
      expect(trip.status).toBe("cancelled");
      expect(trip.cancel_description).toBe(cancelDescription);

      // Las pendientes y confirmadas pasan a rechazadas
      expect(pendingBooking.status).toBe("rejected");
      expect(confirmedBooking.status).toBe("rejected");

      // Las reservas previamente rechazadas o canceladas
      // conservan su estado
      expect(rejectedBooking.status).toBe("rejected");
      expect(cancelledBooking.status).toBe("cancelled");

      // Los demás viajes y sus reservas no se modifican
      expect(anotherTrip.status).toBe("published");
      expect(anotherTrip.cancel_description).toBeNull();
      expect(anotherBooking.status).toBe("pending");
    });
  });

  // ---------------------- REGLAS DE NEGOCIO -------------------- //

  it("debe permitir cancelar un viaje publicado cuya salida ya ha pasado", async () => {
    await withCancellationFixture(async (fixture) => {
      const { trip, carrier } = fixture;

      // Crear una reserva confirmada
      const booking = await createTestBooking(fixture, "confirmed");

      // Simular que ha pasado la hora prevista de salida,
      // pero el transportista todavía no ha iniciado el viaje
      await trip.update({
        departure_at: new Date(Date.now() - 60 * 60 * 1000),
      });

      // Cancelar el viaje
      await cancelTrip(trip.id, carrier.id, cancelDescription);

      await trip.reload();
      await booking.reload();

      expect(trip.status).toBe("cancelled");
      expect(trip.cancel_description).toBe(cancelDescription);
      expect(booking.status).toBe("rejected");
    });
  });

  it("debe impedir cancelar un viaje que ya está en tránsito", async () => {
    await withCancellationFixture(async (fixture) => {
      const { trip, carrier } = fixture;

      // Simular que el viaje ya ha comenzado
      await trip.update({
        status: "in_transit",
      });

      const booking = await createTestBooking(fixture, "in_transit");

      await expect(
        cancelTrip(trip.id, carrier.id, cancelDescription),
      ).rejects.toMatchObject({
        name: "HttpError",
        status: 409,
      });

      await trip.reload();
      await booking.reload();

      // Comprobar que ambos conservan su estado original
      expect(trip.status).toBe("in_transit");
      expect(trip.cancel_description).toBeNull(); // El motivo no debe almacenarse si la cancelación no está permitida
      expect(booking.status).toBe("in_transit");
    });
  });

  it("no debe modificar el viaje ni sus reservas si el motivo está vacío", async () => {
    await withCancellationFixture(async (fixture) => {
      const { trip, carrier } = fixture;

      // Crear una reserva pendiente
      const booking = await createTestBooking(fixture, "pending");

      // Intentar cancelar enviando únicamente espacios
      await expect(
        cancelTrip(trip.id, carrier.id, "   "),
      ).rejects.toMatchObject({
        name: "HttpError",
        status: 400,
        message: "Debes introducir un motivo de la cancelación",
      });

      // Recuperar los datos almacenados en PostgreSQL
      await trip.reload();
      await booking.reload();

      // Comprobar que no se ha producido ningún cambio
      expect(trip.status).toBe("published");
      expect(trip.cancel_description).toBeNull();
      expect(booking.status).toBe("pending");
    });
  });

  // ---------------------- ROLLBACK DE LA TRANSACCIÓN -------------------- //

  it("debe deshacer todos los cambios si falla la operación después de actualizar el viaje", async () => {
    await withCancellationFixture(async (fixture) => {
      const { trip, carrier } = fixture;

      const pendingBooking = await createTestBooking(fixture, "pending");

      const confirmedBooking = await createTestBooking(fixture, "confirmed");

      // Preparar un error para provocar el rollback
      const error = new Error("Error provocado después de cancelar el viaje");

      const hookName = "simulateTripCancellationFailure";

      // Provocar un error después de la actualización real
      Trip.addHook("afterUpdate", hookName, async (updatedTrip, options) => {
        // Asegurar que solo afecta al viaje de esta prueba
        if (updatedTrip.getDataValue("id") !== trip.id) {
          return;
        }

        // Comprobar que existe una transacción
        expect(options.transaction).toBeDefined();

        // Consultar las reservas dentro de la misma transacción
        const pending = await Booking.findByPk(pendingBooking.id, {
          transaction: options.transaction,
        });

        const confirmed = await Booking.findByPk(confirmedBooking.id, {
          transaction: options.transaction,
        });

        // Comprobar que los cambios ya se han producido
        expect(pending?.status).toBe("rejected");
        expect(confirmed?.status).toBe("rejected");

        expect(updatedTrip.getDataValue("status")).toBe("cancelled");

        // Comprobar que el motivo también se ha actualizado dentro de la transacción
        expect(updatedTrip.getDataValue("cancel_description")).toBe(
          cancelDescription,
        );

        // Provocar el fallo antes de confirmar la transacción
        throw error;
      });

      try {
        await expect(
          cancelTrip(trip.id, carrier.id, cancelDescription),
        ).rejects.toBe(error);
      } finally {
        // Eliminar el hook para no afectar a otros tests
        Trip.removeHook("afterUpdate", hookName);
      }

      // Consultar PostgreSQL después del rollback
      await trip.reload();
      await pendingBooking.reload();
      await confirmedBooking.reload();

      // Todos los cambios deben haberse deshecho
      expect(trip.status).toBe("published");
      expect(trip.cancel_description).toBeNull(); // El rollback también debe deshacer el guardado del motivo
      expect(pendingBooking.status).toBe("pending");
      expect(confirmedBooking.status).toBe("confirmed");
    });
  });

  // ---------------------- OPERACIONES CONCURRENTES -------------------- //

  it("debe mantener la consistencia al cancelar un viaje mientras se confirma una reserva", async () => {
        await withCancellationFixture(async (fixture) => {
          const { trip, carrier } = fixture;

          const booking = await createTestBooking(fixture, "pending");

          // Ejecutar ambas operaciones concurrentemente
          const [cancellationResult, confirmationResult] = await Promise.allSettled(
            [
              cancelTrip(trip.id, carrier.id, cancelDescription),

              confirm(booking.id, carrier.id),
            ],
          );

          // La cancelación debe completarse correctamente
          expect(cancellationResult.status).toBe("fulfilled");

          // Si la cancelación se ejecutó primero,
          // la confirmación debe devolver un conflicto
          if (confirmationResult.status === "rejected") {
            expect(confirmationResult.reason).toMatchObject({
              name: "HttpError",
              status: 409,
            });
          }

          // Consultar el resultado final en PostgreSQL
          await trip.reload();
          await booking.reload();

          // Independientemente del orden de ejecución,
          // el viaje debe estar cancelado y la reserva rechazada
          expect(trip.status).toBe("cancelled");
          expect(trip.cancel_description).toBe(cancelDescription);
          expect(booking.status).toBe("rejected");
        });
    });
    

    it("debe conservar el motivo de la cancelación que se completa correctamente", async () => {

        await withCancellationFixture(async ({ trip, carrier }) => {
        
            const firstDescription = "Avería en el vehículo";
            const secondDescription = "Problemas logísticos";
        
            // Ejecutar dos cancelaciones simultáneas con distintos motivos
            const results = await Promise.allSettled([
                cancelTrip(trip.id, carrier.id, firstDescription),
                cancelTrip(trip.id, carrier.id, secondDescription)
            ]);
        
            // Clasificar los resultados de ambas operaciones
            const successfulOperations = results.filter(
                result => result.status === "fulfilled"
            );
        
            const failedOperations = results.filter(
                result => result.status === "rejected"
            );
        
            // Solo una cancelación debe completarse
            expect(successfulOperations).toHaveLength(1);
            expect(failedOperations).toHaveLength(1);
        
            expect(failedOperations[0]?.reason).toMatchObject({
                status: 409,
                message: "Solo se pueden cancelar viajes publicados"
            });
        
            // Consultar el estado final almacenado en PostgreSQL
            await trip.reload();
        
            expect(trip.status).toBe("cancelled");
        
            // Comprobar que se conserva el motivo de la operación exitosa
            expect(trip.cancel_description).toBe(
                successfulOperations[0]?.value.cancel_description
            );
        
            // Identificar qué operación consiguió cancelar el viaje
            const expectedDescription = results[0]?.status === "fulfilled"
                ? firstDescription
                : secondDescription;
        
            expect(trip.cancel_description).toBe(expectedDescription);
        });
    });

  
});
