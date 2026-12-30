import styles from "./MyBookingsPage.module.css";
import {useState, useEffect } from "react";
import BookingCard from "../../../components/bookings/BookingCard/BookingCard";
import BookingFilters from "../../../components/bookings/BookingFilters/BookingFilters";
import BookingSummary from "../../../components/bookings/BookingSummary/BookingSummary";
import type {BookingStatusFilter,BookingSortOrder} from "../../../components/bookings/BookingFilters/BookingFilters";
import type {Booking, UpdateBookingData, CancelBookingData} from "../../../types/booking.types";
import { getBookings, updateBooking, cancelBooking } from "../../../services/bookingService";
import EditBookingModal from "../../../components/bookings/EditBookingModal/EditBookingModal";
import CancelBookingModal from "../../../components/bookings/CancelBookingModal/CancelBookingModal";

function MyBookingsPage(){
    //Estados reservas
    const [bookings, setBookings] = useState<Booking[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    //Estados filtros
    const [statusFilter, setStatusFilter] = useState<BookingStatusFilter>("all");
    const [sortOrder, setSortOrder] = useState<BookingSortOrder>("asc");

    //Estados modal editar reserva
    const [editingBooking, setEditingBooking] = useState<Booking | null>(null);

    //Estados modal cancelar reserva
    const [cancelingBooking, setCancelingBooking] = useState<Booking | null>(null);

    //Cargar reservas
    const loadBookings = async () => {
        const data = await getBookings();
        setBookings(data);
    };

    //Cargar reservas
    useEffect(() => {
        let cancelled = false;
        const loadInitialBookings = async () => {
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

        void loadInitialBookings();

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

    //------------Acciones ------------------//
    //Consultar detalle
    const handleViewDetails = (booking: Booking) => {
        console.log("Consultar reserva:", booking.id);
    };
    
    //Abrir modal de editar reserva
    const handleEdit = (booking: Booking) => {
        setEditingBooking(booking);
    }
    //Cerrar modal de editar reserva sin guardar
    const handleCloseEdit = () => {
        setEditingBooking(null);
    };
    //Guardar editar reserva
    const handleSaveEdit = async (data: UpdateBookingData) => {
        if (!editingBooking) return;

        await updateBooking(editingBooking.id, data);
        // Volvemos a consultar las reservas para obtener los datos actualizados, incluidas sus asociaciones.
        await loadBookings();
        // Cerramos el modal cuando todo ha terminado correctamente.
        setEditingBooking(null);
    };

    //Abrir modal de cancelar reserva
    const handleCancel = (booking: Booking) => {
        setCancelingBooking(booking);
    }
    //Cerrar modal de cancelar reserva sin guardar
    const handleCloseCancel = () => {
        setCancelingBooking(null);
    };
    //Guardar cancelar reserva
    const handleSaveCancel = async (data: CancelBookingData) => {
        if (!cancelingBooking) return;

        await cancelBooking(cancelingBooking.id, data);
        // Volvemos a consultar las reservas para obtener los datos actualizados, incluidas sus asociaciones.
        await loadBookings();
        // Cerramos el modal cuando todo ha terminado correctamente.
        setCancelingBooking(null);
    };
    
    //Renderizar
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
                                    onEdit={handleEdit}
                                    onCancel={handleCancel}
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

            {/* Modal de editar reserva */}
            {editingBooking &&
                <EditBookingModal
                    booking={editingBooking}
                    onClose={handleCloseEdit}
                    onSave={handleSaveEdit}
                />
            }

            {/* Modal de cancelar reserva */}
            {cancelingBooking &&
                <CancelBookingModal
                    booking={cancelingBooking}
                    onClose={handleCloseCancel}
                    onSave={handleSaveCancel}
                />
            }
        </main>
    )
}

export default MyBookingsPage;