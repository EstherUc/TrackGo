import type { UserRole } from "../models/user.model.ts";

export interface RegisterDTO {
    name: string;
    company_name?: string;
    email: string;
    password: string;
    role: Extract<UserRole, "client" | "carrier">;//solo esas dos del tipo UserRole
}

export interface LoginDTO {
    email: string;
    password: string;
}