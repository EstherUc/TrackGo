import { vi } from "vitest";

// Tipo común para los objetos que contienen funciones simuladas
type MockedFunctions = Record<string, ReturnType<typeof vi.fn>>;


// ---------------------- MOCKS DEL REPOSITORIO -------------------- //

export function mockTripRepository(): MockedFunctions {
    return {
        createTrip: vi.fn(),
        findMyTrips: vi.fn(),
        findTripByIdForUpdate: vi.fn(),
        updateTrip: vi.fn(),
        updateTripStatus: vi.fn()
    };
}


// ---------------------- MOCKS DEL SERVICIO DE RESERVAS -------------------- //

export function mockBookingService(): MockedFunctions {
    return {
        hasBookingsByTripId: vi.fn(),
        getCommittedCapacityByTripId: vi.fn(),
        getPendingBookingsByTripId: vi.fn(),
        hasConfirmedBookingsByTripId: vi.fn(),
        rejectBookingsByTripId: vi.fn(),
        startTripBookings: vi.fn(),
        completeTripBookings: vi.fn()
    };
}