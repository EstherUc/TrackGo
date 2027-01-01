import styles from "./BookingSummary.module.css";

interface BookingSummaryProps{
    total: number;
    pending: number;
    confirmed: number;
    inTransit: number;
}

function BookingSummary({total, pending, confirmed, inTransit}: BookingSummaryProps){
    return(
        <section className={styles.summary}>
            <article className={styles.card}>
                <span className={styles.label}>Total de reservas</span>
                <strong className={styles.total}>{total}</strong>
            </article>

            <article className={`${styles.card} ${styles.pending}`}>
                <span className={styles.label}>Pendientes</span>
                <strong>{pending}</strong>
            </article>

            <article className={`${styles.card} ${styles.confirmed}`}>
                <span className={styles.label}>Confirmadas</span>
                <strong>{confirmed}</strong>
            </article>

            <article className={`${styles.card} ${styles.inTransit}`}>
                <span className={styles.label}>En tránsito</span>
                <strong>{inTransit}</strong>
            </article>
        </section>
    );
}

export default BookingSummary;