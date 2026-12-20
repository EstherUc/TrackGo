import { Sequelize } from 'sequelize';
import { env } from "./env.ts";


// const DB_NAME = process.env.POSTGRES_DB;
// const DB_USER = process.env.POSTGRES_USER;
// const DB_PASSWORD = process.env.POSTGRES_PASSWORD;

// const DB_HOST = process.env.POSTGRES_HOST;
// const DB_PORT = 5432;
const DIALECT = "postgres";
const LOGGING = console.log;

const connection = new Sequelize(
    env.POSTGRES_DB,
    env.POSTGRES_USER,
    env.POSTGRES_PASSWORD,
    {
        host: env.POSTGRES_HOST,
        port: env.POSTGRES_PORT,
        dialect: DIALECT,
        logging: LOGGING,
    }
)
export default connection;