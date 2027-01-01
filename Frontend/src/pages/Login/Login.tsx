import { useState } from "react";
import styles from "./Login.module.css";
import { useAuth } from "../../hooks/useAuth";

function Login() {
    const context = useAuth();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleSubmit = async (e: React.SyntheticEvent) => {
        e.preventDefault();

        console.log("Correo:", email);
        console.log("Contraseña:", password);
        try {
            await context.login({
                email,
                password
            });

            console.log("Inicio de sesión correcto");

        } catch (e) {
            if (e instanceof Error) {
                setError(e.message);
            } else {
                setError("Ha ocurrido un error inesperado")
            }
        } finally {
            setLoading(false);
        }
    };
    return (
        <main className={styles.container}>
            <form className={styles.form} onSubmit={handleSubmit}>
                <h1>Iniciar sesión</h1>
                {error && (
                    <p className={styles.error}>
                        {error}
                    </p>
                )}
                <div className={styles.formGroup}>
                    <label htmlFor="email">Correo electrónico</label>
                    <input
                        type="email"
                        id="email"
                        name="email"
                        placeholder="Introduce tu correo"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                    />
                </div>

                <div className={styles.formGroup}>
                    <label htmlFor="password">Contraseña</label>
                    <input
                        type="password"
                        id="password"
                        name="password"
                        placeholder="Introduce tu contraseña"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                </div>

                <button type="submit" disabled={loading}>
                    {loading ? "Iniciando sesión..." : "Iniciar sesión"}
                </button>
            </form>
        </main>
    );
}

export default Login;