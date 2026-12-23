import { Op, col, fn, literal, where } from "sequelize";
import type { OrderItem, WhereOptions } from "sequelize";
import { Location } from "../models/models.ts";
import type { LocationDTO, SearchLocationsFilters } from "../types/location.types.ts";

// Equivalencias usadas con translate(lower(...)) en PostgreSQL para buscar
// sin distinguir mayúsculas ni tildes/diacríticos sin requerir extensiones extra.
export const ACCENTED_CHARS = "áàäâãéèëêíìïîóòöôõúùüûñç";
export const NORMALIZED_CHARS = "aaaaaeeeeiiiiooooouuuunc";

const LOCATION_ATTRIBUTES: (keyof LocationDTO)[] = [
    "id",
    "ine_code",
    "name",
    "province",
    "latitude",
    "longitude"
];

/**
 * Normaliza un texto de búsqueda a minúsculas y sin tildes/diacríticos.
 */
export function normalizeSearchText(value: string): string {
    return value
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Escapa los comodines de SQL LIKE (% _ \) para tratarlos como caracteres literales.
 */
export function escapeLikePattern(value: string): string {
    return value.replace(/[\\%_]/g, "\\$&");
}

function buildNormalizedLikeCondition(columnName: "name" | "province", normalizedTerm: string) {
    const escaped = escapeLikePattern(normalizedTerm);
    return where(
        fn("translate", fn("lower", col(columnName)), ACCENTED_CHARS, NORMALIZED_CHARS),
        { [Op.like]: `%${escaped}%` }
    );
}

/**
 * Busca municipios filtrando por texto libre (nombre o provincia), nombre y/o provincia
 * de forma insensible a mayúsculas y tildes.
 * Cuando se busca por nombre o texto libre, prioriza coincidencias por prefijo en el nombre.
 */
export async function searchLocations(filters: SearchLocationsFilters): Promise<LocationDTO[]> {
    const conditions: WhereOptions[] = [];
    const normalizedSearch = filters.search ? normalizeSearchText(filters.search) : undefined;
    const normalizedName = filters.name ? normalizeSearchText(filters.name) : undefined;
    const normalizedProvince = filters.province ? normalizeSearchText(filters.province) : undefined;

    if (normalizedSearch) {
        conditions.push({
            [Op.or]: [
                buildNormalizedLikeCondition("name", normalizedSearch),
                buildNormalizedLikeCondition("province", normalizedSearch)
            ]
        });
    }

    if (normalizedName) {
        conditions.push(buildNormalizedLikeCondition("name", normalizedName));
    }

    if (normalizedProvince) {
        conditions.push(buildNormalizedLikeCondition("province", normalizedProvince));
    }

    const order: OrderItem[] = [];
    const prefixTerm = normalizedName ?? normalizedSearch;
    if (prefixTerm && Location.sequelize) {
        const escapedPrefix = Location.sequelize.escape(`${escapeLikePattern(prefixTerm)}%`);
        order.push([
            literal(
                `CASE WHEN translate(lower("Location"."name"), '${ACCENTED_CHARS}', '${NORMALIZED_CHARS}') LIKE ${escapedPrefix} THEN 0 ELSE 1 END`
            ),
            "ASC"
        ]);
    }
    order.push(["name", "ASC"], ["province", "ASC"]);

    const rows = await Location.findAll({
        attributes: LOCATION_ATTRIBUTES,
        where: conditions.length > 0 ? { [Op.and]: conditions } : undefined,
        order,
        limit: filters.limit,
        raw: true
    });

    return rows as unknown as LocationDTO[];
}

/**
 * Busca un municipio por su identificador interno.
 */
export async function findLocationById(id: number): Promise<LocationDTO | null> {
    const row = await Location.findByPk(id, {
        attributes: LOCATION_ATTRIBUTES,
        raw: true
    });

    return (row as unknown as LocationDTO | null) ?? null;
}
