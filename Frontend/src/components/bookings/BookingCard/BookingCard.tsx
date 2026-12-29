import styles from "./BookingCard.module.css";
import BookingStatusBadge from "../BookingStatusBadge/BookingStatusBadge";
import type {Booking, UserRole} from "../../../types/booking.types";

interface BookingCardProps{
    booking: Booking;
    role: UserRole;
    onViewDetails: (booking:Booking) => void;
    onEdit?: (booking: Booking) => void;
    onCancel?: (booking: Booking) => void;
    onConfirm?: (booking: Booking) => void;
    onReject?: (booking: Booking) => void;
}

function BookingCard({booking, role, onViewDetails, onEdit, onCancel, onConfirm, onReject }: BookingCardProps) {
    const departureDate = new Date(booking.trip.departure_at);
    const arrivalDate = new Date(booking.trip.arrival_at);

    const isTripAvailable =
        booking.trip.status === "published" &&
        departureDate.getTime() > Date.now();

    const canClientEdit =
        role === "client" &&
        booking.status === "pending" &&
        isTripAvailable;

    const canClientCancel =
        role === "client" &&
        (booking.status === "pending" || booking.status === "confirmed") &&
        isTripAvailable;

    const canCarrierManage =
        role === "carrier" &&
        booking.status === "pending" &&
        isTripAvailable;

    const formatDate = (date: Date) => {
        return new Intl.DateTimeFormat("es-ES", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        }).format(date);
    };

    const formatPrice = (priceCents: number) => {
        return new Intl.NumberFormat("es-ES", {
            style: "currency",
            currency: "EUR"
        }).format(priceCents / 100);
    };

    const formatWeight = (weightGrams: number) => {
        return new Intl.NumberFormat("es-ES").format(weightGrams / 1000) + " kg";
    };

    const formatVolume = (volumeLitres: number) => {
        return new Intl.NumberFormat("es-ES").format(volumeLitres) + " L";
    };

    const contactName =
        role === "carrier"
            ? booking.client.name
            : booking.trip.carrier.company_name || booking.trip.carrier.name;

    const contactLabel =
        role === "carrier"
            ? "Cliente"
            : "Transportista";

    return (
        <article className={styles.card}>

            <header className={styles.header}>
                <div>
                    <span className={styles.bookingId}>
                        Reserva #{booking.id}
                    </span>
                    <BookingStatusBadge status={booking.status} />

                    {/* <p>Ejemplos de estados de las reservas</p>
                    <div className={styles.badges}>
                        <BookingStatusBadge status="pending"/>
                        <BookingStatusBadge status="confirmed"/>
                        <BookingStatusBadge status="rejected"/>
                        <BookingStatusBadge status="cancelled"/>
                        <BookingStatusBadge status="in_transit"/>
                        <BookingStatusBadge status="delivered"/> 
                    </div> */}
                </div>

                <button
                    type="button"
                    className={styles.detailsButton}
                    onClick={() => onViewDetails(booking)}
                >
                    Ver detalles
                </button>
            </header>

            <section className={styles.route}>
                <div className={styles.location}>
                    <span className={styles.locationLabel}>Origen</span>
                    <strong>{booking.trip.pickup_point}</strong>
                    <span className={styles.date}>
                        {formatDate(departureDate)}
                    </span>
                </div>

                <span className={styles.routeArrow}>→</span>

                <div className={styles.location}>
                    <span className={styles.locationLabel}>Destino</span>
                    <strong>{booking.trip.delivery_point}</strong>
                    <span className={styles.date}>
                        {formatDate(arrivalDate)}
                    </span>
                </div>
            </section>

            <section className={styles.information}>
                <div className={styles.infoItem}>
                    <span>Mercancía</span>
                    <strong>{booking.cargo_description}</strong>
                </div>

                <div className={styles.infoItem}>
                    <span>Volumen</span>
                    <strong>{formatVolume(booking.volume_l)}</strong>
                </div>

                <div className={styles.infoItem}>
                    <span>Peso</span>
                    <strong>{formatWeight(booking.weight_g)}</strong>
                </div>

                <div className={styles.infoItem}>
                    <span>{contactLabel}</span>
                    <strong>{contactName}</strong>
                </div>
            </section>

            <footer className={styles.footer}>
                <div className={styles.price}>
                    <span>Precio total</span>
                    <strong>{formatPrice(booking.total_price_cents)}</strong>
                </div>

                <div className={styles.actions}>

                    {canClientEdit && onEdit && (
                        <button
                            type="button"
                            className={styles.editButton}
                            onClick={() => onEdit(booking)}
                        >
                            Editar
                        </button>
                    )}

                    {canClientCancel && onCancel && (
                        <button
                            type="button"
                            className={styles.cancelButton}
                            onClick={() => onCancel(booking)}
                        >
                            Cancelar reserva
                        </button>
                    )}

                    {canCarrierManage && onConfirm && (
                        <button
                            type="button"
                            className={styles.confirmButton}
                            onClick={() => onConfirm(booking)}
                        >
                            Confirmar
                        </button>
                    )}

                    {canCarrierManage && onReject && (
                        <button
                            type="button"
                            className={styles.rejectButton}
                            onClick={() => onReject(booking)}
                        >
                            Rechazar
                        </button>
                    )}

                </div>
            </footer>

        </article>
    );
}

export default BookingCard;