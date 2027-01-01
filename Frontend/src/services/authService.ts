
import type { LoginCredentials, LoginResponse, MeResponse } from "../types/auth.types";
import { HttpError } from "../errors/HttpError";
const API_URL = import.meta.env.VITE_API_URL;

export async function login(
    credentials: LoginCredentials,
): Promise<LoginResponse> {

    const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        credentials: "include",
        body: JSON.stringify(credentials)
    });

    const data: LoginResponse = await response.json();

    if (!response.ok) {
        throw new HttpError(
            response.status,
            data.error || data.message || "Error al iniciar sesión"
        );
    }

    return data;
}

export async function logout(): Promise<void> {

    const response = await fetch(`${API_URL}/auth/logout`, {
        method: "POST",
        credentials: "include"
    });

    if (!response.ok) {
        throw new HttpError(
            response.status,
            "Error al cerrar sesión"
        );
    }
}

export async function getCurrentUser(signal?: AbortSignal): Promise<MeResponse> {

    const response = await fetch(`${API_URL}/auth/me`, {
        method: "GET",
        credentials: "include",
        signal
    });

    const data: MeResponse = await response.json();

    if (!response.ok) {
        throw new HttpError(
            response.status,
            "Error al obtener el usuario"
        );
    }

    return data;
}