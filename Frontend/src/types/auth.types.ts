export type UserRole = "client" | "carrier" | "admin";

export type VerificationStatus = "pending" | "verified" | "rejected";

export interface User {
    id: number;
    name: string;
    company_name: string | null;
    email: string;
    role: UserRole;
    verification_status: VerificationStatus | null;
}

export interface LoginCredentials {
    email: string;
    password: string;
}

export interface LoginResponse {
    ok: boolean;
    message: string;
    error?: string;
    data: User;
}

export interface MeResponse {
    ok: boolean;
    data: User;
}
