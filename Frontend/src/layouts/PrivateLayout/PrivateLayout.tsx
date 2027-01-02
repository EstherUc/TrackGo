import { Outlet } from "react-router-dom";
import Sidebar from "../../components/sidebar/Sidebar";

function PrivateLayout() {
    return (
        <div>
            <Sidebar />

            <main>
                <Outlet />
            </main>
        </div>
    );
}

export default PrivateLayout;