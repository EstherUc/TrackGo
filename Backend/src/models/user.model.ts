import { Model, DataTypes } from "sequelize";

import type {
    InferAttributes,            // obtiene los tipos de los atributos del modelo
    InferCreationAttributes,    // determina los atributos necesarios para crear un registro
    CreationOptional            // indica que un atributo se puede omitir al crear un registro
} from "sequelize";

import connection from "../config/db.ts"


// Definir los tipos de los ENUM
export type UserRole = "client" | "carrier" | "admin"; //Roles usuario
export type VerificationStatus = "pending" | "verified" | "rejected"; // Estados de verificación del transportista


// Definir la clase User
class User extends Model<InferAttributes<User>, InferCreationAttributes<User>>{
    declare id: CreationOptional<number>;                       //Es CreationOptional porque el id lo genera PostgreSQL
    declare name: string;
    declare company_name: string | null;
    declare email: string;
    declare password_hash: string;
    declare role: UserRole;
    declare verification_status: VerificationStatus | null;     // Estado de verificación del transportista (null para clientes y administradores)
    declare verified_by: number | null;                         // ID del administrador que realiza la verificación (FK users)
    declare created_at: CreationOptional<Date>;                 //Es CreationOptional porque la fecha se genera automáticamente al crear un usuario
}


// Configuración del modelo USer
User.init(
    {
        id:{
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },
        name:{
            type: DataTypes.STRING(100),
            allowNull: false,
            // Eliminar los espacios al principio y al final
            set(value: string) {
                this.setDataValue("name", value.trim()); 
            },
            validate: {
                notNull: {
                    msg: "El nombre es obligatorio"
                },
                notEmpty: {
                    msg: "El nombre no puede estar vacío"
                },
                len: {
                    args: [3, 100],
                    msg: "El nombre debe tener entre 3 y 100 caracteres"
                }
            }
        },
        company_name:{
            type: DataTypes.STRING(150),
            allowNull: true
        },
        email:{
            type: DataTypes.STRING(150),
            allowNull: false,
            unique: true,
            // normalizar el email antes de almacenarlo (sin espacios y en minúsculas)
            set(value: string) {
                this.setDataValue( "email", value.trim().toLowerCase());
            },
            validate: {
                notNull: {
                    msg: "El email es obligatorio"
                },
                notEmpty: {
                    msg: "El email no puede estar vacío"
                },
                isEmail: {
                    msg: "El formato del email no es válido"
                },
                len: {
                    args: [1, 150],
                    msg: "El email no puede superar los 150 caracteres"
                }
            }
        },
        password_hash:{
            type: DataTypes.STRING(255),
            allowNull: false,
            validate: {
                notNull: {
                    msg: "El hash de la contraseña es obligatorio"
                },
                notEmpty: {
                    msg: "El hash no puede estar vacío"
                }
            }
        },
        role:{
            type: DataTypes.ENUM("client","carrier","admin"),
            allowNull: false
        },
        verification_status:{
            type: DataTypes.ENUM("pending","verified","rejected"),
            allowNull: true
        },
        // Clave foránea 
        verified_by:{
            type: DataTypes.INTEGER,
            allowNull: true,
            references:{
                model: "users",
                key: "id"
            },
            onDelete: "RESTRICT"  // Impide eliminar un usuario que figura como verificador de otro usuario
        },
        created_at:{
            type: DataTypes.DATE,
            allowNull: false
        }
    },
    {
        sequelize: connection,
        modelName: "User",
        tableName: "users",
        timestamps: true,
        createdAt: "created_at",
        updatedAt: false,
        // Excluir por defecto los hashes de las contraseñas (para las consultas)
        defaultScope:{ 
            attributes: {
                exclude: ["password_hash"]
            }
        }
    }
);




export default User;