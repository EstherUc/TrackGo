import { Model, DataTypes } from "sequelize";

import type {
    InferAttributes,            // obtiene los tipos de los atributos del modelo
    InferCreationAttributes,    // determina los atributos necesarios para crear un registro
    CreationOptional            // indica que un atributo se puede omitir al crear un registro
} from "sequelize";

import connection from "../config/db.ts"


// Definir los tipos de los ENUM
export type TripStatus = "published" | "in_transit" | "completed" | "cancelled"; //(publicado, en curso, finalizado o cancelado)



// Definir la clase Trip
class Trip extends Model<InferAttributes<Trip>, InferCreationAttributes<Trip>>{
    declare id: CreationOptional<number>;                           //Es CreationOptional porque el id lo genera PostgreSQL
    declare carrier_id: number;                                    // ID del transportista que publica el viaje (FK users)
    declare origin_id: number;                                     // ID del municipio de origen (FK locations)
    declare destination_id: number;                                // ID del municipio de destino (FK locations)
    declare pickup_point: string;                                 // Dirección o punto concreto de recogida de la mercancía
    declare delivery_point: string;                               // Dirección o punto concreto de entrega de la mercancía
    declare departure_at: Date;                                   // Fecha y hora previstas de salida
    declare arrival_at: Date;                                     // Fecha y hora previstas de llegada
    declare capacity_l: number;                                   // Capacidad total ofrecida para mercancías en litros
    declare capacity_g: number;                                   // Capacidad total de peso ofrecida en gramos
    declare price_per_m3_cents: number;                             // Tarifa por metro cúbico expresada en céntimos de euro
    declare min_price_cents: number;                               // Precio mínimo por reserva expresado en céntimos de euro
    declare status: CreationOptional<TripStatus>;                  // Estado del viaje (publicado, en curso, finalizado o cancelado)
    declare cancel_description: CreationOptional<string | null>;    // Motivo de cancelación del viaje
    declare created_at: CreationOptional<Date>;                     // Fecha y hora de creación del viaje (automática)
    declare updated_at: CreationOptional<Date>;                     // Fecha y hora de la última modificación (automática)
}


// Configuración del modelo Trip
Trip.init(
    {
        id: {
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },
        // Transportista que publica el viaje (FK)
        carrier_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
            references: {
                model: "users",
                key: "id"
            },
            onDelete: "RESTRICT" // Impide eliminar un transportista que tiene viajes asociados
        },
        // Municipio de origen (FK)
        origin_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
            references: {
                model: "locations",
                key: "id"
            },
            onDelete: "RESTRICT" // Impide eliminar un municipio utilizado como origen de un viaje
        },
        // Municipio de destino (FK)
        destination_id: {
            type: DataTypes.INTEGER,
            allowNull: false,
            references: {
                model: "locations",
                key: "id"
            },
            onDelete: "RESTRICT" // Impide eliminar un municipio utilizado como destino de un viaje
        },
        pickup_point: {
            type: DataTypes.TEXT,
            allowNull: false,
            // normalizar el punto de recogida antes de almacenarlo
            set(value: string) {
                this.setDataValue("pickup_point", value.trim());
            },
            validate: {
                notNull: {
                    msg: "El punto de recogida es obligatorio"
                },
                notEmpty: {
                    msg: "El punto de recogida no puede estar vacío"
                }
            }
        },
        delivery_point: {
            type: DataTypes.TEXT,
            allowNull: false,
            // normalizar el punto de entrega antes de almacenarlo
            set(value: string) {
                this.setDataValue("delivery_point", value.trim());
            },
            validate: {
                notNull: {
                    msg: "El punto de entrega es obligatorio"
                },
                notEmpty: {
                    msg: "El punto de entrega no puede estar vacío"
                }
            }
        },
        departure_at: {
            type: DataTypes.DATE,
            allowNull: false,
            validate: {
                notNull: {
                    msg: "La fecha de salida es obligatoria"
                },
                isDate: {
                    args: true,
                    msg: "La fecha de salida no es válida"
                }
            }
        },
        arrival_at: {
            type: DataTypes.DATE,
            allowNull: false,
            validate: {
                notNull: {
                    msg: "La fecha de llegada es obligatoria"
                },
                isDate: {
                    args: true,
                    msg: "La fecha de llegada no es válida"
                }
            }
        },
        capacity_l: {
            type: DataTypes.INTEGER,
            allowNull: false,
            validate: {
                isInt: {
                    msg: "La capacidad en litros debe ser un número entero"
                },
                min: {
                    args: [1],
                    msg: "La capacidad en litros debe ser mayor que 0"
                }
            }
        },
        capacity_g: {
            type: DataTypes.INTEGER,
            allowNull: false,
            validate: {
                isInt: {
                    msg: "La capacidad en gramos debe ser un número entero"
                },
                min: {
                    args: [1],
                    msg: "La capacidad en gramos debe ser mayor que 0"
                }
            }
        },
        price_per_m3_cents: {
            type: DataTypes.INTEGER,
            allowNull: false,
            validate: {
                isInt: {
                    msg: "El precio por m³ debe expresarse en céntimos enteros"
                },
                min: {
                    args: [1],
                    msg: "El precio por m³ debe ser mayor que 0"
                }
            }
        },
        min_price_cents: {
            type: DataTypes.INTEGER,
            allowNull: false,
            validate: {
                isInt: {
                    msg: "El precio mínimo debe expresarse en céntimos enteros"
                },
                min: {
                    args: [0],
                    msg: "El precio mínimo no puede ser negativo"
                }
            }
        },
        status: {
            type: DataTypes.ENUM(
                "published",
                "in_transit",
                "completed",
                "cancelled"
            ),
            allowNull: false,
            defaultValue: "published"
        },
        cancel_description: {
        type: DataTypes.TEXT,
        allowNull: true,
        defaultValue: null,
        // Eliminar los espacios al principio y al final del motivo
        set(value: string | null) {
            this.setDataValue("cancel_description", value?.trim() ?? null);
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
        modelName: "Trip",
        tableName: "trips",
        timestamps: true,
        createdAt: "created_at",
        updatedAt: "updated_at",

        // Validaciones que dependen de varios atributos
        validate: {
            differentLocations(this: Trip) {
                if (
                    this.origin_id != null &&
                    this.destination_id != null &&
                    this.origin_id === this.destination_id
                ) {
                    throw new Error(
                        "El origen y el destino deben ser diferentes"
                    );
                }
            },
            arrivalAfterDeparture(this: Trip) {
                if (
                    this.departure_at instanceof Date &&
                    this.arrival_at instanceof Date &&
                    this.arrival_at.getTime() <=
                        this.departure_at.getTime()
                ) {
                    throw new Error(
                        "La fecha de llegada debe ser posterior a la de salida"
                    );
                }
            }
        }
    }
);





export default Trip;