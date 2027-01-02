import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";

function PublicRouter() {
    const { user, isAuthenticated, loading } = useAuth();

    if (loading) {
        return <p>Comprobando sesión...</p>;
    }

    if (isAuthenticated) {
        // Redirigimos al usuario a su página inicial dependiendo del perfil que tenga.
        switch (user?.role) {
            case "admin":
                return <Navigate to="/dashboard" replace />;

            case "client":
                return <Navigate to="/viajes-disponibles" replace />;

            case "carrier":
                return <Navigate to="/mis-viajes" replace />;

            default:
                // Si el perfil no está reconocido, lo enviamos a una página de acceso no disponible.
                return <Navigate to="/acceso-no-disponible" replace />;
        }
    }

    // Si el usuario no está autenticado, permitimos el acceso a las rutas públicas.
    return <Outlet />;
}

export default PublicRouter;