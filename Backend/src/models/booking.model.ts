import { Model, DataTypes } from "sequelize";

import type {
    InferAttributes,            // obtiene los tipos de los atributos del modelo
    InferCreationAttributes,    // determina los atributos necesarios para crear un registro
    CreationOptional            // indica que un atributo se puede omitir al crear un registro
} from "sequelize";

import connection from "../config/db.ts"


// Definir los tipos de los ENUM

// Estado de una reserva
export type BookingStatus = "pending"      // Pendiente de confirmación por el transportista
                        | "confirmed"    // Reserva confirmada
                        | "rejected"     // Reserva rechazada
                        | "cancelled"    // Reserva cancelada
                        | "in_transit"   // Mercancía en tránsito
                        | "delivered";   // Mercancía entregada



// Definir la clase Booking
class Booking extends Model<InferAttributes<Booking>, InferCreationAttributes<Booking>> {
    declare id: CreationOptional<number>;             // Es CreationOptional porque el id lo genera PostgreSQL
    declare trip_id: number;                          // ID del viaje sobre el que se realiza la reserva (FK trips)
    declare client_id: number;                        // ID del cliente que solicita la reserva (FK users)
    declare cargo_description: string;                // Descripción de la mercancía que se quiere transportar
    declare volume_l: number;                         // Volumen de la mercancía reservado en litros
    declare weight_g: number;                         // Peso de la mercancía reservado en gramos
    declare total_price_cents: number;                // Precio total de la reserva en céntimos de euro
    declare status: CreationOptional<BookingStatus>; // Estado de la reserva (pending por defecto)
    declare cancel_description: string | null;        // Motivo de la cancelación
    declare created_at: CreationOptional<Date>;       // Fecha y hora de creación de la reserva (automática)
    declare updated_at: CreationOptional<Date>;       // Fecha y hora de la última modificación (automática)
}



// Configuración del modelo Booking
Booking.init(
    {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },
        // Viaje sobre el que se realiza la reserva (FK)
        trip_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
            references: {
                model: "trips",
                key: "id"
            },
            onDelete: "RESTRICT" // Impide eliminar un viaje que tiene reservas asociadas
        },
        // Cliente que solicita la reserva (FK)
        client_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
            references: {
                model: "users",
                key: "id"
            },
            onDelete: "RESTRICT" // Impide eliminar un cliente que tiene reservas asociadas
        },
        cargo_description: {
            type: DataTypes.TEXT,
            allowNull: false,
            // Eliminar los espacios al principio y al final de la descripción
            set(value: string) {
                this.setDataValue("cargo_description", value.trim());
            },
            validate: {
                notNull: {
                    msg: "La descripción de la mercancía es obligatoria"
                },
                notEmpty: {
                    msg: "La descripción de la mercancía no puede estar vacía"
                }
            }
        },
        volume_l: {
            type: DataTypes.INTEGER,
            allowNull: false,
            validate: {
                notNull: {
                    msg: "El volumen de la mercancía es obligatorio"
                },
                isInt: {
                    msg: "El volumen en litros debe ser un número entero"
                },
                min: {
                    args: [1],
                    msg: "El volumen en litros debe ser mayor que 0"
                }
            }
        },
        weight_g: {
            type: DataTypes.INTEGER,
            allowNull: false,
            validate: {
                notNull: {
                    msg: "El peso de la mercancía es obligatorio"
                },
                isInt: {
                    msg: "El peso en gramos debe ser un número entero"
                },
                min: {
                    args: [1],
                    msg: "El peso en gramos debe ser mayor que 0"
                }
            }
        },
        total_price_cents: {
            type: DataTypes.INTEGER,
            allowNull: false,
            validate: {
                notNull: {
                    msg: "El precio total de la reserva es obligatorio"
                },
                isInt: {
                    msg: "El precio total debe expresarse en céntimos enteros"
                },
                min: {
                    args: [1],
                    msg: "El precio total de la reserva debe ser mayor que 0"
                }
            }
        },
        status: {
            type: DataTypes.ENUM(
                "pending",
                "confirmed",
                "rejected",
                "cancelled",
                "in_transit",
                "delivered"
            ),
            allowNull: false,
            defaultValue: "pending"
        },
        cancel_description: {
            type: DataTypes.TEXT,
            allowNull: true,
            // Eliminar los espacios al principio y al final de la descripción
            set(value: string | null) {
                this.setDataValue("cancel_description", value?.trim() || null);
            },
            validate: {
                notEmpty: {
                    msg: "El motivo de la cancelación no puede estar vacío"
                }
            }
        },
        created_at: {
            type: DataTypes.DATE,
            allowNull: false
        },
        updated_at: {
            type: DataTypes.DATE,
            allowNull: false
        }
    },
    {
        sequelize: connection,
        modelName: "Booking",
        tableName: "bookings",
        timestamps: true,
        createdAt: "created_at",
        updatedAt: "updated_at"
    }
);




export default Booking;
