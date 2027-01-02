import { Outlet } from "react-router-dom";
import Sidebar from "../../components/sidebar/Sidebar";
import styles from "./PublicLayout.module.css";

function PublicLayout() {
    return (
        <div className={styles["public-layout"]}>
            <Sidebar />

            <main className={styles["public-content"]}>
                <Outlet />
            </main>
        </div>
    );
}

export default PublicLayout;