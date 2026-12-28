import styles from "./MyBookingsPage.module.css";

function MyBookingsPage(){
    return(
        <main className={styles.myBookingsPage}>
            <header className={styles.header}>
                <h1>Mis reservas</h1>
                <p>Consulta y gestiona las reservas de tus envíos</p>
                <section className={styles.content}>
                    <p>Datos de las reservas</p>
                </section>
            </header>
        </main>
    )
}

export default MyBookingsPage;