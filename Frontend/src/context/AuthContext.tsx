import { createContext, useState, useEffect } from "react";
import type { User, LoginCredentials } from "../types/auth.types";
import * as authService from "../services/authService";
import { HttpError } from "../errors/HttpError";


export interface AuthContextType {
    user: User | null;
    isAuthenticated: boolean;
    loading: boolean;

    login: (credentials: LoginCredentials) => Promise<void>;
    logout: () => Promise<void>;
    refreshUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
    children: React.ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
    const [user, setUser] = useState<User | null>(null);
    const [loading, setLoading] = useState<boolean>(true);

    useEffect(() => {
        const controller = new AbortController();
        const checkSession = async () => {
            try {
                const response = await authService.getCurrentUser(controller.signal);
                setUser(response.data);
            } catch (error) {
                if (error instanceof Error && error.name === "AbortError") {
                    return;
                }
                if (error instanceof HttpError && (error.status === 401 || error.status === 404)) {
                    setUser(null);
                    return;
                }

                console.error("Error al comprobar la sesión:", error);
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        };
        checkSession();
        return () => {
            controller.abort();
        };
    }, [])

    const login = async (credentials: LoginCredentials): Promise<void> => {
        const response = await authService.login(credentials);

        setUser(response.data);
    };

    const logout = async (): Promise<void> => {
        await authService.logout();

        setUser(null);
    };

    const refreshUser = async (): Promise<void> => {
        try {
            const response = await authService.getCurrentUser();
            setUser(response.data);
        } catch (error) {
            if (error instanceof HttpError && (error.status === 401 || error.status === 404)) {
                setUser(null);
            }

            throw error;
        }
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                loading,
                isAuthenticated: user !== null,
                login,
                logout,
                refreshUser
            }}>
            {children}
        </AuthContext.Provider>
    );
}