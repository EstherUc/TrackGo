import { Outlet } from "react-router-dom";
import Sidebar from "../../components/sidebar/Sidebar";
import styles from "./PrivateLayout.module.css";

function PrivateLayout() {
    return (
        <div className={styles["private-layout"]}>
            <Sidebar />

            <main className={styles["private-content"]}>
                <Outlet />
            </main>
        </div>
    );
}

export default PrivateLayout;