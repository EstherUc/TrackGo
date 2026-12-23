// Archivo de declaración para ampliar los tipos de Express.
import type { UserRole, VerificationStatus } from "../models/user.model.ts";
export interface AuthUser {
    id: number;
    role: UserRole;
    verification_status: VerificationStatus | null;
}

declare global {
    namespace Express {
        interface Request {
            user?: AuthUser;
        }
    }
}

export {};