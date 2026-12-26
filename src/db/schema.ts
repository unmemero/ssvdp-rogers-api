import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const user = sqliteTable("user", {
	id: text("id").primaryKey(),
	name: text("name").notNull(),
	email: text("email").notNull().unique(),
	emailVerified: integer("email_verified", { mode: "boolean" }).notNull(),
	image: text("image"),
	createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
	updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});

export const session = sqliteTable("session", {
	id: text("id").primaryKey(),
	expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
	token: text("token").notNull().unique(),
	createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
	updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
	ipAddress: text("ip_address"),
	userAgent: text("user_agent"),
	userId: text("user_id")
		.notNull()
		.references(() => user.id, { onDelete: "cascade" }),
});

export const account = sqliteTable("account", {
	id: text("id").primaryKey(),
	accountId: text("account_id").notNull(),
	providerId: text("provider_id").notNull(),
	userId: text("user_id")
		.notNull()
		.references(() => user.id, { onDelete: "cascade" }),
	accessToken: text("access_token"),
	refreshToken: text("refresh_token"),
	idToken: text("id_token"),
	accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp" }),
	refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp" }),
	scope: text("scope"),
	password: text("password"),
	createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
	updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
});

export const verification = sqliteTable("verification", {
	id: text("id").primaryKey(),
	identifier: text("identifier").notNull(),
	value: text("value").notNull(),
	expiresAt: integer("expires_at", { mode: "timestamp" }).notNull(),
	createdAt: integer("created_at", { mode: "timestamp" }),
	updatedAt: integer("updated_at", { mode: "timestamp" }),
});

export function generateMemberId(): string {
	return `mem_${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
}

export const members = sqliteTable(
	"members",
	{
		id: text("id")
			.primaryKey()
			.$defaultFn(() => generateMemberId()),
		email: text("email").notNull().unique(),
		displayName: text("display_name").notNull(),
		phone: text("phone"),
		roles: text("roles").notNull().default('["member"]'),
		active: integer("active", { mode: "boolean" }).notNull().default(true),
		createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
	},
	(table) => [
		check(
			"members_roles_json_array",
			sql`json_valid(${table.roles}) AND json_type(${table.roles}) = 'array'`,
		),
	],
);

export function generateQuickLinkId(): string {
	return `ql_${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
}

export const quickLinks = sqliteTable(
	"quick_links",
	{
		id: text("id")
			.primaryKey()
			.$defaultFn(() => generateQuickLinkId()),
		title: text("title").notNull(),
		titleEs: text("title_es"),
		url: text("url").notNull(),
		sortOrder: integer("sort_order").notNull().default(0),
		createdAt: integer("created_at", { mode: "timestamp" }).notNull(),
		updatedAt: integer("updated_at", { mode: "timestamp" }).notNull(),
	},
	(table) => [
		check("quick_links_title_nonempty", sql`length(trim(${table.title})) > 0`),
		check(
			"quick_links_title_es_valid",
			sql`${table.titleEs} IS NULL OR length(trim(${table.titleEs})) > 0`,
		),
		check("quick_links_url_nonempty", sql`length(trim(${table.url})) > 0`),
	],
);
