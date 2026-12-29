import type { BookingStatus } from "../../../types/booking.types";
import styles from "./BookingFilters.module.css";

export type BookingStatusFilter= BookingStatus | "all";
export type BookingSortOrder = "asc" | "desc";

interface BookingFiltersProps{
    status: BookingStatusFilter;
    sortOrder: BookingSortOrder;
    onStatusChange: (status: BookingStatusFilter) => void;
    onSortChange: (sortOrder: BookingSortOrder) => void;
}

function BookingFilters({status, sortOrder, onStatusChange, onSortChange}:BookingFiltersProps){
    return(
        <section className={styles.filters}>
            <div className={styles.filterGroup}>
                <label htmlFor="bookingStatus"> Estado de la reserva </label>
                <select 
                    id="bookingStatus" 
                    value={status} 
                    onChange={(event) => onStatusChange(event.target.value as BookingStatusFilter)}
                >
                    <option value="all">Todos los estados</option>
                    <option value="pending">Pendientes</option>
                    <option value="confirmed">Confirmadas</option>
                    <option value="rejected">Rechazadas</option>
                    <option value="cancelled">Canceladas</option>
                    <option value="in_transit">En tránsito</option>
                    <option value="delivered">Entregadas</option>
                </select>
            </div>

            <div className={styles.filterGroup}>
                <label htmlFor="bookingSort"> Ordenar por fecha de salida </label>
                <select
                    id="bookingSort"
                    value={sortOrder}
                    onChange={(event) => onSortChange(event.target.value as BookingSortOrder)
                    }
                >
                    <option value="asc">Fecha más próxima</option>
                    <option value="desc">Fecha más lejana</option>
                </select>
            </div>
        </section>
    );
}

export default BookingFilters;