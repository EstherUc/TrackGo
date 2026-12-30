import styles from "./CancelBookingModal.module.css";
import { useState } from "react";
import type { FormEvent } from "react";
import type { Booking, CancelBookingData } from "../../../types/booking.types.ts";

interface CancelBookingModalProps {
    booking: Booking;
    onClose: () => void;
    onSave: (data: CancelBookingData) => Promise<void>;
}

const CancelBookingModal = ({booking, onClose, onSave}: CancelBookingModalProps) => {
    //Estados
    const [cancelDescription, setCancelDescription] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    
    //Guardar cambios
    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);

        const description = cancelDescription.trim();
        
        if (!description) {
            setError("Es obligatorio indicar el motivo de la cancelación.");
            return;
        }
        
        const data: CancelBookingData = {
            cancel_description: description
        };

        try {
            setLoading(true);
            await onSave(data);
        } catch (error) {
            setError(
                error instanceof Error
                    ? error.message
                    : "No se han podido guardar los cambios."
            );
        } finally {
            setLoading(false);
        }
    };

    //Renderizar
    return (
        <div
            className={styles.overlay}
            onClick={loading ? undefined : onClose}
        >
            <section
                className={styles.modal}
                role="dialog"
                aria-modal="true"
                aria-labelledby="cancel-booking-title"
                onClick={(event) => event.stopPropagation()}
            >
                <header className={styles.header}>
                    <div>
                        <span className={styles.bookingId}>
                            Reserva #{booking.id}
                        </span>
                        <h2 id="cancel-booking-title">Cancelar reserva</h2>
                    </div>

                    <button
                        type="button"
                        className={styles.closeButton}
                        onClick={onClose}
                        disabled={loading}
                        aria-label="Cerrar"
                    >
                        ×
                    </button>
                </header>

                <form onSubmit={handleSubmit}>
                    <div className={styles.body}>
                        <div className={styles.field}>
                            <label htmlFor="cancel-description">
                                Motivo de la cancelación
                            </label>
                            <textarea
                                id="cancel-description"
                                value={cancelDescription}
                                placeholder="Explica brevemente por qué deseas cancelar la reserva..."
                                onChange={(event) => setCancelDescription(event.target.value)}
                                rows={3}
                                maxLength={500}
                                required
                                disabled={loading}
                            />
                        </div>

                        {error && (
                            <p className={styles.error} role="alert">
                                {error}
                            </p>
                        )}
                    </div>

                    <footer className={styles.footer}>
                        <button
                            type="button"
                            className={styles.cancelButton}
                            onClick={onClose}
                            disabled={loading}
                        >
                            Volver
                        </button>

                        <button
                            type="submit"
                            className={styles.saveButton}
                            disabled={loading}
                        >
                            {loading ? "Cancelando..." : "Confirmar cancelación"}
                        </button>
                    </footer>
                </form>
            </section>
        </div>
    );
};

export default CancelBookingModal;