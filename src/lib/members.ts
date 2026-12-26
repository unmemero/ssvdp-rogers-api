import { sql } from "drizzle-orm";
import type { AppDb } from "../db/index.ts";
import { members } from "../db/schema.ts";
import { getAuthenticatedMember } from "./auth.ts";
import { maskEmail, normalizeEmail } from "./validation.ts";

export const VALID_ROLES = [
	"member",
	"president",
	"vice-president",
	"treasurer",
	"secretary",
	"call-intake",
	"portal-admin",
] as const;

export type Role = (typeof VALID_ROLES)[number];

function toRole(value: unknown): Role | null {
	if (typeof value !== "string") {
		return null;
	}
	return VALID_ROLES.find((role) => role === value) ?? null;
}

export function hasRole(roles: ReadonlyArray<Role>, required: Role): boolean {
	return roles.includes(required);
}

export interface ActiveMember {
	id: string;
	email: string;
	displayName: string;
	phone: string | null;
	roles: Array<Role>;
	active: true;
}

export function validateRoles(items: ReadonlyArray<unknown>): Array<Role> {
	const unique = new Set<Role>();
	for (const item of items) {
		const role = toRole(item);
		if (!role) {
			throw new Error(`Invalid role value: ${String(item)}`);
		}
		unique.add(role);
	}

	if (unique.size === 0) {
		throw new Error("At least one valid role is required");
	}

	return [...unique];
}

// Roles base array stringified for DB OPS
export function serializeRoles(roles: ReadonlyArray<Role>): string {
	return JSON.stringify(validateRoles(roles));
}

export function parseRoles(raw: string): Array<Role> {
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		const hint = raw.includes(String.raw`\"`)
			? ' (found escaped quotes — store valid JSON like ["member"])'
			: "";
		throw new Error(`Invalid roles JSON in member record${hint}`);
	}

	if (!Array.isArray(parsed)) {
		throw new Error("Member roles must be a JSON array");
	}

	return validateRoles(parsed);
}

export async function findActiveMemberByEmail(
	db: AppDb,
	email: string,
): Promise<ActiveMember | null> {
	const normalized = normalizeEmail(email);
	if (!normalized) {
		console.warn("[members] Member lookup rejected: empty or invalid email format");
		return null;
	}

	const rows = await db
		.select()
		.from(members)
		.where(sql`lower(${members.email}) = ${normalized}`)
		.limit(1);

	const row = rows[0];
	if (!row) {
		console.warn(`[members] Member lookup denied: email not found (${maskEmail(normalized)})`);
		return null;
	}

	if (!row.active) {
		console.warn(`[members] Member lookup denied: member inactive (${row.id})`);
		return null;
	}

	return {
		id: row.id,
		email: row.email,
		displayName: row.displayName,
		phone: row.phone ?? null,
		roles: parseRoles(row.roles),
		active: true,
	};
}

export async function requireMember(headers: Headers, allowedRoles?: ReadonlyArray<Role>) {
	const authContext = await getAuthenticatedMember(headers);
	if (!authContext) {
		return { ok: false as const, status: 401 as const, error: "Unauthorized" };
	}

	if (
		allowedRoles &&
		allowedRoles.length > 0 &&
		!allowedRoles.some((role) => hasRole(authContext.member.roles, role))
	) {
		return { ok: false as const, status: 403 as const, error: "Forbidden" };
	}

	return { ok: true as const, authContext };
}
