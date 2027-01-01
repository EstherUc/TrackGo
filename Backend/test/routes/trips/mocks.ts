import { vi } from "vitest";

// Tipo explícito para no depender de tipos internos de Vitest al exportar.
type MockedFunctions = Record<string, ReturnType<typeof vi.fn>>;


// ---------------------- MOCKS DE REPOSITORIOS -------------------- //

// Mantener activos los servicios reales y simular únicamente sus accesos a datos.
export function mockTripRepository(): MockedFunctions {

    return {
        createTrip: vi.fn(),
        findMyTrips: vi.fn(),
        findTripByIdForUpdate: vi.fn(),
        updateTrip: vi.fn(),
        updateTripStatus: vi.fn()
    };
}


export function mockBookingRepository(): { default: MockedFunctions } {

    return {
        default: {
            existsByTripId: vi.fn(),
            getCommittedCapacityByTripId: vi.fn(),
            getPendingBookingsByTripId: vi.fn(),
            hasConfirmedBookingsByTripId: vi.fn(),
            rejectBookingsByTripId: vi.fn(),
            startTripBookings: vi.fn(),
            completeTripBookings: vi.fn()
        }
    };
}
