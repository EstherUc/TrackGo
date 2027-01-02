
import { useState } from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import logo from "../../assets/logos/trackgo-logo.webp";
import styles from "./Sidebar.module.css";

type NavItem = {
    to: string;
    label: string;
    icon: string;
};

const NAV_ITEMS: NavItem[] = [
    { to: "/dashboard", label: "Dashboard", icon: "⌂" },
    { to: "/envios", label: "Envíos", icon: "↗" },
    { to: "/transportistas", label: "Transportistas", icon: "T" },
    { to: "/clientes", label: "Clientes", icon: "U" },
    { to: "/como-funciona", label: "Cómo funciona", icon: "?" },
    { to: "/my-bookings", label: "Mis reservas", icon: "?" },
];

const PUBLIC_NAV_ITEMS: NavItem[] = [
    { to: "/viajes-disponibles", label: "Viajes disponibles", icon: "↗" },
    { to: "/como-funciona", label: "Cómo funciona", icon: "?" },
];

function Sidebar() {
    const { logout, user, isAuthenticated } = useAuth();

    // Comprobamos si debemos mostrar la navegación pública o privada.
    const isPublic = !isAuthenticated;

    const [collapsed, setCollapsed] = useState(false);
    return (
        <aside
            className={`${styles.sidebar} ${collapsed ? styles.collapsed : ""}`}>
            {/* CABECERA */}
            <div className={styles.header}>
                <div className={styles.logoContainer}>
                    <img
                        src={logo}
                        alt="TrackGo"
                        className={styles.logo}
                    />
                </div>
            </div>
            {/* USUARIO */}
            {!isPublic && (
                <div className={styles.saludo}>
                    {!collapsed ? (
                        <>
                            <span>¡Hola!</span>
                            <strong>{user?.name || "Usuario"}</strong>
                        </>
                    ) : (
                        <span title={`Hola ${user?.name || "Usuario"}`}>
                            {user?.name?.charAt(0).toUpperCase() || "U"}
                        </span>
                    )}
                </div>
            )}

            {/* BOTÓN PLEGAR */}
            <button
                type="button"
                className={styles.toggle}
                onClick={() => setCollapsed((prev) => !prev)}
                aria-expanded={!collapsed}
                aria-label={collapsed ? "Expandir menú" : "Plegar menú"}
            >
                <span>{collapsed ? "›" : "‹"}</span>
            </button>

            {/* NAVEGACIÓN */}
            <nav
                className={styles.nav}
                aria-label="Navegación principal"
            >
                {(isPublic ? PUBLIC_NAV_ITEMS : NAV_ITEMS).map(({ to, label, icon }) => (
                    <NavLink
                        key={to}
                        to={to}
                        title={collapsed ? label : undefined}
                        className={({ isActive }) =>
                            `${styles.link} ${isActive ? styles.active : ""
                            }`
                        }
                    >
                        <span className={styles.icon}>{icon}</span>

                        <span className={styles.label}>
                            {label}
                        </span>
                    </NavLink>
                ))}
            </nav>
            {/* ACCIONES PÚBLICAS */}
            {isPublic && (
                <div className={styles.publicActions}>
                    <NavLink
                        to="/login"
                        className={styles.link}
                        title="Iniciar sesión"
                    >
                        <span className={styles.icon}>⇥</span>

                        {!collapsed && (
                            <span className={styles.label}>Iniciar sesión</span>
                        )}
                    </NavLink>

                    <NavLink
                        to="/registro"
                        className={styles.link}
                        title="Registrarse"
                    >
                        <span className={styles.icon}>＋</span>

                        {!collapsed && (
                            <span className={styles.label}>Registrarse</span>
                        )}
                    </NavLink>
                </div>
            )}

            {/* CERRAR SESIÓN */}
            {!isPublic && (
                <button
                    type="button"
                    className={`${styles.link} ${styles.logout}`}
                    title={collapsed ? "Cerrar sesión" : undefined}
                    onClick={() => void logout()}
                >
                    <span className={styles.icon}>⇥</span>

                    {!collapsed && (
                        <span className={styles.label}>
                            Cerrar sesión
                        </span>
                    )}
                </button>
            )}

        </aside>
    )
}
export default Sidebar;