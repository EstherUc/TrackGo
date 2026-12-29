import styles from "./BookingStatusBadge.module.css";
import type { BookingStatus } from "../../../types/booking.types";

interface BookingStatusBadgeProps{
    status: BookingStatus;
}

const statusLabels: Record <BookingStatus, string>={
    pending: "Pendiente",
    confirmed: "Confirmada",
    rejected: "Rechazada",
    cancelled: "Cancelada",
    in_transit: "En tránsito",
    delivered: "Entregada"
}

function BookingStatusBadge({status}: BookingStatusBadgeProps){
    return(
        <span className={`${styles.badge} ${styles[status]}`}>
            {statusLabels[status]}
        </span>
    );
}

export default BookingStatusBadge;