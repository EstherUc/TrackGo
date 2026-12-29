import {useState, useEffect } from "react";
import styles from "./MyBookingsPage.module.css";
import BookingCard from "../../../components/bookings/BookingCard/BookingCard";
import BookingFilters from "../../../components/bookings/BookingFilters/BookingFilters";
import BookingSummary from "../../../components/bookings/BookingSummary/BookingSummary";
import type {Booking} from "../../../types/booking.types";
import type {BookingStatusFilter,BookingSortOrder} from "../../../components/bookings/BookingFilters/BookingFilters";
import { getBookings } from "../../../services/bookingService";
// ---------------------- DATOS DE PRUEBA ---------------------- //

// const mockBookings: Booking[] = [
// {
// id: 1,
// trip_id: 101,
// client_id: 2,
// cargo_description: "Material informático",
// volume_l: 500,
// weight_g: 120000,
// total_price_cents: 7500,
// status: "pending",
// created_at: "2026-12-20T10:00:00.000Z",
// updated_at: "2026-12-20T10:00:00.000Z",
// trip: {
// id: 101,
// carrier_id: 3,
// origin_id: 1,
// destination_id: 2,
// pickup_point: "Bilbao",
// delivery_point: "Madrid",
// departure_at: "2027-01-05T08:00:00.000Z",
// arrival_at: "2027-01-05T16:00:00.000Z",
// capacity_l: 3000,
// capacity_g: 1000000,
// price_per_m3_cents: 15000,
// min_price_cents: 5000,
// status: "published",
// created_at: "2026-12-15T10:00:00.000Z",
// updated_at: "2026-12-15T10:00:00.000Z",
// carrier: {
// id: 3,
// name: "Carlos García",
// company_name: "Transportes García",
// email: "carlos@example.com",
// role: "carrier",
// verification_status: "verified",
// verified_by: 1,
// created_at: "2026-10-01T10:00:00.000Z"
// }
// },
// client: {
// id: 2,
// name: "Ana López",
// company_name: "Distribuciones López",
// email: "ana@example.com",
// role: "client",
// verification_status: null,
// verified_by: null,
// created_at: "2026-10-10T10:00:00.000Z"
// }
// },
// {
// id: 2,
// trip_id: 102,
// client_id: 2,
// cargo_description: "Mobiliario de oficina",
// volume_l: 800,
// weight_g: 250000,
// total_price_cents: 12000,
// status: "confirmed",
// created_at: "2026-12-18T10:00:00.000Z",
// updated_at: "2026-12-19T10:00:00.000Z",
// trip: {
// id: 102,
// carrier_id: 4,
// origin_id: 2,
// destination_id: 3,
// pickup_point: "Madrid",
// delivery_point: "Valencia",
// departure_at: "2027-01-10T09:00:00.000Z",
// arrival_at: "2027-01-10T13:00:00.000Z",
// capacity_l: 4000,
// capacity_g: 2000000,
// price_per_m3_cents: 15000,
// min_price_cents: 5000,
// status: "published",
// created_at: "2026-12-12T10:00:00.000Z",
// updated_at: "2026-12-12T10:00:00.000Z",
// carrier: {
// id: 4,
// name: "Laura Martín",
// company_name: "Transportes Martín",
// email: "laura@example.com",
// role: "carrier",
// verification_status: "verified",
// verified_by: 1,
// created_at: "2026-09-15T10:00:00.000Z"
// }
// },
// client: {
// id: 2,
// name: "Ana López",
// company_name: "Distribuciones López",
// email: "ana@example.com",
// role: "client",
// verification_status: null,
// verified_by: null,
// created_at: "2026-10-10T10:00:00.000Z"
// }
// },
// {
// id: 3,
// trip_id: 103,
// client_id: 2,
// cargo_description: "Productos textiles",
// volume_l: 1200,
// weight_g: 350000,
// total_price_cents: 18000,
// status: "in_transit",
// created_at: "2026-12-15T10:00:00.000Z",
// updated_at: "2026-12-27T08:00:00.000Z",
// trip: {
// id: 103,
// carrier_id: 3,
// origin_id: 1,
// destination_id: 3,
// pickup_point: "Bilbao",
// delivery_point: "Valencia",
// departure_at: "2026-12-27T08:00:00.000Z",
// arrival_at: "2026-12-29T14:00:00.000Z",
// capacity_l: 5000,
// capacity_g: 3000000,
// price_per_m3_cents: 15000,
// min_price_cents: 5000,
// status: "in_transit",
// created_at: "2026-12-10T10:00:00.000Z",
// updated_at: "2026-12-27T08:00:00.000Z",
// carrier: {
// id: 3,
// name: "Carlos García",
// company_name: "Transportes García",
// email: "carlos@example.com",
// role: "carrier",
// verification_status: "verified",
// verified_by: 1,
// created_at: "2026-10-01T10:00:00.000Z"
// }
// },
// client: {
// id: 2,
// name: "Ana López",
// company_name: "Distribuciones López",
// email: "ana@example.com",
// role: "client",
// verification_status: null,
// verified_by: null,
// created_at: "2026-10-10T10:00:00.000Z"
// }
// },
// {
// id: 4,
// trip_id: 104,
// client_id: 2,
// cargo_description: "Repuestos industriales",
// volume_l: 300,
// weight_g: 90000,
// total_price_cents: 6000,
// status: "delivered",
// created_at: "2026-12-05T10:00:00.000Z",
// updated_at: "2026-12-10T15:00:00.000Z",
// trip: {
// id: 104,
// carrier_id: 4,
// origin_id: 3,
// destination_id: 1,
// pickup_point: "Valencia",
// delivery_point: "Bilbao",
// departure_at: "2026-12-09T08:00:00.000Z",
// arrival_at: "2026-12-10T15:00:00.000Z",
// capacity_l: 3000,
// capacity_g: 2000000,
// price_per_m3_cents: 15000,
// min_price_cents: 5000,
// status: "completed",
// created_at: "2026-12-01T10:00:00.000Z",
// updated_at: "2026-12-10T15:00:00.000Z",
// carrier: {
// id: 4,
// name: "Laura Martín",
// company_name: "Transportes Martín",
// email: "laura@example.com",
// role: "carrier",
// verification_status: "verified",
// verified_by: 1,
// created_at: "2026-09-15T10:00:00.000Z"
// }
// },
// client: {
// id: 2,
// name: "Ana López",
// company_name: "Distribuciones López",
// email: "ana@example.com",
// role: "client",
// verification_status: null,
// verified_by: null,
// created_at: "2026-10-10T10:00:00.000Z"
// }
// }
// ];


function MyBookingsPage(){
    // const [bookings] = useState<Booking[]>(mockBookings);
    const [bookings, setBookings] = useState<Booking[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [statusFilter, setStatusFilter] = useState<BookingStatusFilter>("all");
    const [sortOrder, setSortOrder] = useState<BookingSortOrder>("asc");

    //Cargar reservas
    useEffect(() => {
        let cancelled = false;
        const loadBookings = async () => {
            try {
                setLoading(true);
                setError(null);

                const data = await getBookings();
                if (!cancelled) {
                    setBookings(data);
                }
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : "No se pudieron cargar las reservas"
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        void loadBookings();

        return () => {
            cancelled = true;
        };
    }, []);

    //Totales con respecto a las reservas, no tiene en cuenta las filtradas
    const total = bookings.length;
    const pending = bookings.filter(booking => booking.status === "pending").length;
    const confirmed = bookings.filter(booking => booking.status === "confirmed").length;
    const inTransit = bookings.filter(booking => booking.status === "in_transit").length;

    //Filtros
    const filteredBookings = bookings
        .filter(booking =>
            statusFilter === "all" ||
            booking.status === statusFilter
        )
        .sort((a, b) => {
            const dateA = new Date(a.trip.departure_at).getTime();
            const dateB = new Date(b.trip.departure_at).getTime();
            return sortOrder === "asc"
                ? dateA - dateB
                : dateB - dateA;
        });

    //Acciones
    const handleViewDetails = (booking: Booking) => {
        console.log("Consultar reserva:", booking.id);
    };
    
    return(
        <main className={styles.myBookingsPage}>
            <header className={styles.header}>
                <h1>Mis reservas</h1>
                <p>Consulta y gestiona las reservas de tus envíos</p>
            </header>
               
            <section className={styles.content}>
                <BookingSummary 
                    total={total}
                    pending={pending}
                    confirmed={confirmed}
                    inTransit={inTransit}
                />
                
                <section className={styles.filters}>
                    <h2>Filtrar reservas</h2>
                    <BookingFilters
                        status={statusFilter}
                        sortOrder={sortOrder}
                        onStatusChange={setStatusFilter}
                        onSortChange={setSortOrder}
                    />
                </section>
                
                <section className={styles.cards}>
                    <h2>Datos de las reservas</h2>

                    {loading ? (
                        <p className={styles.emptyState}> Cargando reservas... </p>
                    ) : error ? (
                        <p className={styles.emptyState}> {error} </p>
                    ) : filteredBookings.length > 0 ? (
                        <div className={styles.cards}>
                            {filteredBookings.map(booking => (
                                <BookingCard
                                    key={booking.id}
                                    booking={booking}
                                    role="client"
                                    onViewDetails={handleViewDetails}
                                />
                            ))}
                        </div>
                    ) : (
                        <p className={styles.emptyState}>
                            No hay reservas que coincidan con el filtro seleccionado.
                        </p>
                    )}

                </section>
            </section>
        </main>
    )
}

export default MyBookingsPage;