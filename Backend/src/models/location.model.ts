import { Model, DataTypes } from "sequelize";

import type {
    InferAttributes,            // obtiene los tipos de los atributos del modelo
    InferCreationAttributes,    // determina los atributos necesarios para crear un registro
    CreationOptional            // indica que un atributo se puede omitir al crear un registro
} from "sequelize";

import connection from "../config/db.ts"


// Definir la clase Location
class Location extends Model<InferAttributes<Location>, InferCreationAttributes<Location>>{
    declare id: CreationOptional<number>;   //Es CreationOptional porque el id lo genera PostgreSQL
    declare ine_code: string;               // Código oficial del INE de cinco dígitos (conserva los ceros iniciales)
    declare name: string;
    declare province: string;
    declare latitude: number;               // Coordenada geográfica de latitud en grados decimales
    declare longitude: number;              // Coordenada geográfica de longitud en grados decimales
}


// Configuración del modelo Location
Location.init(
    {
        id:{
            type: DataTypes.INTEGER,
            primaryKey: true,
            autoIncrement: true
        },
        ine_code:{
            type: DataTypes.STRING(5),
            allowNull: false,
            unique: true
        },
        name:{
            type: DataTypes.STRING(150),
            allowNull: false
        },
        province:{
            type: DataTypes.STRING(100),
            allowNull: false
        },
        latitude:{
            type: DataTypes.DOUBLE,
            allowNull: false
        },
        longitude:{
            type: DataTypes.DOUBLE,
            allowNull: false
        }
    },
    {
        sequelize: connection, 
        modelName: "Location",  
        tableName: "locations",
        timestamps: false   // esta tabla no tiene created_at ni updated_at
    }
);


export default Location;