
import { useState } from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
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
];

function Sidebar() {
    const { logout, user } = useAuth();
    const [collapsed, setCollapsed] = useState(false);
    return (
        <aside
            className={`${styles.sidebar} ${collapsed ? styles.collapsed : ""}`}>
            {/* CABECERA */}
            <div className={styles.header}>
                <span className={styles.logo}>T</span>
                <span className={styles.title}>TrackGo</span>
            </div>
            {/* USUARIO */}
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
                {NAV_ITEMS.map(({ to, label, icon }) => (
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

            {/* CERRAR SESIÓN */}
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

        </aside>
    )
}
export default Sidebar;