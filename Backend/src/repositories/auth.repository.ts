import User, { type UserRole, type VerificationStatus } from "../models/user.model.ts";

// DATOS NECESARIOS PARA CREAR UN USUARIO
interface CreateUserData {
    name: string;
    company_name: string | null;
    email: string;
    password_hash: string;
    role: UserRole;
    verification_status: VerificationStatus | null;
    verified_by: number | null;
}

// BUSCAR USUARIO POR EMAIL
export async function findUserByEmail(email: string): Promise<User | null> {
    return await User.findOne({
        where: { email }
    });
}

// CREAR USUARIO
export async function createUser(data: CreateUserData): Promise<User> {
    return await User.create(data);
}

export async function findUserByEmailWithPassword(
    email: string
): Promise<User | null> {
    return await User.unscoped().findOne({
        where: { email }
    });
}

// BUSCAR USUARIO POR ID
export async function findUserById(id: string): Promise<User | null> {
    return await User.findByPk(id);
}

// BUSCAR DATOS DE AUTENTICACIÓN POR ID
export async function findUserAuthDataById(
    id: string
): Promise<Pick<User, "id" | "role" | "verification_status"> | null> {
    return await User.findByPk(id, {
        attributes: ["id", "role", "verification_status"]
    });
}