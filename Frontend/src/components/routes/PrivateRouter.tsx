import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";

function PrivateRouter() {
    const { isAuthenticated, loading } = useAuth();
    // Obtenemos la ruta actual del usuario para poder guardarla y devolverlo a ella después de iniciar sesión.
    // useLocation: Hook de React Router que permite obtener información sobre la ubicación y la ruta actual del usuario.
    const location = useLocation();

    if (loading) {
        return <p>Comprobando sesión...</p>;
    }

    if (!isAuthenticated) {
        return (
            <Navigate
                to="/login"
                 // Guardamos la ruta que el usuario intentaba visitar para devolverlo allí después de iniciar sesión.
                state={{ from: location }}
                replace
            />
        );
    }

    return <Outlet />;
}

export default PrivateRouter;