import { createBrowserRouter, Navigate } from "react-router";
import PrivateRouter from "../components/routes/PrivateRouter";
import PublicRouter from "../components/routes/PublicRouter";
import PrivateLayout from "../layouts/PrivateLayout/PrivateLayout";
import PublicLayout from "../layouts/PublicLayout/PublicLayout";
import Login from "../pages/Login/Login";
import HowItWorks from "../pages/HowItWorks/HowItWorks";
import MyBookingsPage from "../pages/bookings/MyBookingsPage/MyBookingsPage";


const router = createBrowserRouter([
    // RUTAS DE AUTENTICACIÓN
    // Ejemplo para añadir una nueva ruta:
    // { path: "/registro", element: <Register /> }
    {
        element: <PublicRouter />,
        children: [
            {
                path: "/login",
                element: <Login />
            }
        ]
    },

    // RUTAS PÚBLICAS
    // Accesibles con o sin sesión iniciada.
    // Ejemplo para añadir una nueva ruta:  en children
    // { path: "/viajes-disponibles", element: <AvailableTrips /> }
    {
        element: <PublicLayout />,
        children: [
            { path: "/como-funciona", element: <HowItWorks /> }
        ]
    },

    // RUTAS PRIVADAS
    // Requieren que el usuario haya iniciado sesión.
    // Ejemplo para añadir una nueva ruta: en children
    // { path: "/dashboard", element: <Dashboard /> }
    {
        element: <PrivateRouter />,
        children: [
            {
                element: <PrivateLayout />,
                children: [
                    // Añadir aquí las rutas privadas.
                    { path: "/como-funciona", element: <HowItWorks /> },
                    { path: "/my-bookings", element: <MyBookingsPage /> },
                ]
            }
        ]
    },

    // RUTA POR DEFECTO: redirige al Login si la URL no existe.
    {
        path: "*",
        element: <p>Página no encontrada</p>
    }
]);

export default router;