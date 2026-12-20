import "dotenv/config"; //cargar las variables de .env en process.env


//definir las variables de entorno que usa la API y sus tipos
interface Env {
    NODE_ENV: "development" | "production" | "test";
    BACKEND_PORT: number;
    FRONTEND_URL: string;
    JWT_SECRET: string;
    POSTGRES_HOST: string;
    POSTGRES_PORT: number;
    POSTGRES_USER: string;
    POSTGRES_PASSWORD: string;
    POSTGRES_DB: string;
}

//variables que TrackGo necesita obligatoriamente para funcionar. (Las demás tendrán valores por defecto si no vienen con valor)
const REQUIRED = ["JWT_SECRET", "POSTGRES_HOST", "POSTGRES_USER", "POSTGRES_PASSWORD", "POSTGRES_DB"];


// Lee las variables de entorno, comprueba que estén las obligatorias
// y devuelve la configuración completa con sus valores y tipos correctos.
const getEnv = (): Env => {
  const missing = REQUIRED.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`Faltan variables de entorno: ${missing.join(", ")}. Revisa tu .env (mira .env.example)`);
  }

  return {
    NODE_ENV: (process.env.NODE_ENV as Env["NODE_ENV"]) || "development",
    BACKEND_PORT: Number(process.env.APP_PORT) || 3000,
    FRONTEND_URL: process.env.FRONTEND_URL || "http://localhost:5173",
    // El "!" es seguro aquí: acabamos de comprobar que existen
    JWT_SECRET: process.env.JWT_SECRET!,
    POSTGRES_HOST: process.env.POSTGRES_HOST!,
    POSTGRES_PORT: 5432,
    POSTGRES_USER: process.env.POSTGRES_USER!,
    POSTGRES_PASSWORD: process.env.POSTGRES_PASSWORD!,
    POSTGRES_DB: process.env.POSTGRES_DB!
  };
};

export const env = getEnv();