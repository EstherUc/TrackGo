import styles from "./EditBookingModal.module.css"
import { useState } from "react";
import type { FormEvent } from "react";
import type { Booking, UpdateBookingData } from "../../../types/booking.types.ts";

interface EditBookingModalProps {
    booking: Booking;
    onClose: () => void;
    onSave: (data: UpdateBookingData) => Promise<void>;
}

const EditBookingModal = ({booking, onClose, onSave}: EditBookingModalProps) => {
    //Estados
    const [cargoDescription, setCargoDescription] = useState(booking.cargo_description);
    const [volume, setVolume] = useState(String(booking.volume_l));
    const [weight, setWeight] = useState(String(booking.weight_g));
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    //Formatear precio
    const formattedPrice = new Intl.NumberFormat("es-ES", {
        style: "currency",
        currency: "EUR"
    }).format(booking.total_price_cents / 100);

    //Guardar cambios
    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);

        const description = cargoDescription.trim();
        const volumeValue = Number(volume);
        const weightValue = Number(weight);

        if (!description) {
            setError("La descripción de la mercancía es obligatoria.");
            return;
        }

        if (!Number.isInteger(volumeValue) || volumeValue <= 0) {
            setError("El volumen debe ser un número entero mayor que cero.");
            return;
        }

        if (!Number.isInteger(weightValue) || weightValue <= 0) {
            setError("El peso debe ser un número entero mayor que cero.");
            return;
        }

        const data: UpdateBookingData = {
            cargo_description: description,
            volume_l: volumeValue,
            weight_g: weightValue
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
                aria-labelledby="edit-booking-title"
                onClick={(event) => event.stopPropagation()}
            >
                <header className={styles.header}>
                    <div>
                        <span className={styles.bookingId}>
                            Reserva #{booking.id}
                        </span>
                        <h2 id="edit-booking-title">Editar reserva</h2>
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
                            <label htmlFor="cargo-description">
                                Descripción de la mercancía
                            </label>
                            <textarea
                                id="cargo-description"
                                value={cargoDescription}
                                onChange={(event) => setCargoDescription(event.target.value)}
                                rows={3}
                                maxLength={500}
                                required
                                disabled={loading}
                            />
                        </div>

                        <div className={styles.fieldsRow}>
                            <div className={styles.field}>
                                <label htmlFor="volume">
                                    Volumen (litros)
                                </label>
                                <input
                                    id="volume"
                                    type="number"
                                    min="1"
                                    step="1"
                                    value={volume}
                                    onChange={(event) => setVolume(event.target.value)}
                                    required
                                    disabled={loading}
                                />
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="weight">
                                    Peso (gramos)
                                </label>
                                <input
                                    id="weight"
                                    type="number"
                                    min="1"
                                    step="1"
                                    value={weight}
                                    onChange={(event) => setWeight(event.target.value)}
                                    required
                                    disabled={loading}
                                />
                            </div>
                        </div>

                        <div className={styles.priceInfo}>
                            <span>Precio actual de la reserva</span>
                            <strong>{formattedPrice}</strong>
                            <small>
                                El precio se recalculará al guardar los cambios.
                            </small>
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
                            Cancelar
                        </button>

                        <button
                            type="submit"
                            className={styles.saveButton}
                            disabled={loading}
                        >
                            {loading ? "Guardando..." : "Guardar cambios"}
                        </button>
                    </footer>
                </form>
            </section>
        </div>
    );
};

export default EditBookingModal;