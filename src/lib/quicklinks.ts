import { asc, eq } from "drizzle-orm";
import type { AppDb } from "../db/index.ts";
import { quickLinks } from "../db/schema.ts";
import type { ValidationResult } from "./validation.ts";
import { hasControlChars, isObject } from "./validation.ts";

const MAX_TITLE_LENGTH = 128;
const MAX_URL_LENGTH = 2048;
const MIN_SORT_ORDER = 0;
const MAX_SORT_ORDER = 100;
const QUICK_LINK_ID_PATTERN = /^ql_[0-9a-f]{12}$/;
const WHITESPACE_PATTERN = /\s/;

export interface QuickLinkRecord {
	id: string;
	title: string;
	titleEs: string | null;
	url: string;
	sortOrder: number;
	createdAt: string;
	updatedAt: string;
}

export interface CreateQuickLinkInput {
	title: string;
	titleEs: string | null;
	url: string;
	sortOrder: number;
}

export interface UpdateQuickLinkInput {
	title: string;
	titleEs: string | null;
	url: string;
	sortOrder?: number;
}

function serializeQuickLink(row: typeof quickLinks.$inferSelect): QuickLinkRecord {
	return {
		id: row.id,
		title: row.title,
		titleEs: row.titleEs ?? null,
		url: row.url,
		sortOrder: row.sortOrder,
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
	};
}

export function isValidQuickLinkId(id: string): boolean {
	return QUICK_LINK_ID_PATTERN.test(id);
}

export function validateQuickLinkTitle(value: unknown): ValidationResult<string> {
	if (typeof value !== "string") {
		return { ok: false, error: "Title must be a string." };
	}

	const trimmed = value.trim();
	if (trimmed.length === 0) {
		return { ok: false, error: "Title is required." };
	}
	if (trimmed.length > MAX_TITLE_LENGTH) {
		return { ok: false, error: `Title must be at most ${MAX_TITLE_LENGTH} characters.` };
	}
	if (hasControlChars(trimmed)) {
		return { ok: false, error: "Title contains invalid control characters." };
	}

	return { ok: true, data: trimmed };
}

export function validateOptionalQuickLinkTitle(value: unknown): ValidationResult<string | null> {
	if (value === undefined || value === null) {
		return { ok: true, data: null };
	}

	if (typeof value !== "string") {
		return { ok: false, error: "Spanish title must be a string." };
	}

	const trimmed = value.trim();
	if (trimmed.length === 0) {
		return { ok: true, data: null };
	}
	if (trimmed.length > MAX_TITLE_LENGTH) {
		return { ok: false, error: `Spanish title must be at most ${MAX_TITLE_LENGTH} characters.` };
	}
	if (hasControlChars(trimmed)) {
		return { ok: false, error: "Spanish title contains invalid control characters." };
	}

	return { ok: true, data: trimmed };
}

export function validateQuickLinkUrl(value: unknown): ValidationResult<string> {
	if (typeof value !== "string") {
		return { ok: false, error: "URL must be a string." };
	}

	const trimmed = value.trim();
	if (trimmed.length === 0) {
		return { ok: false, error: "URL is required." };
	}
	if (trimmed.length > MAX_URL_LENGTH) {
		return { ok: false, error: `URL must be at most ${MAX_URL_LENGTH} characters.` };
	}
	if (hasControlChars(trimmed) || WHITESPACE_PATTERN.test(trimmed)) {
		return { ok: false, error: "URL contains invalid characters." };
	}

	if (trimmed.startsWith("/")) {
		if (trimmed.startsWith("//") || trimmed.includes("\\")) {
			return { ok: false, error: "Internal URL path is invalid." };
		}
		return { ok: true, data: trimmed };
	}

	let parsed: URL;
	try {
		parsed = new URL(trimmed);
	} catch {
		return { ok: false, error: "URL must be a valid http(s) URL or internal path." };
	}

	if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
		return { ok: false, error: "URL must use http://, https://, or an internal /path." };
	}
	if (parsed.username || parsed.password) {
		return { ok: false, error: "URL must not include embedded credentials." };
	}

	return { ok: true, data: trimmed };
}

export function validateSortOrder(value: unknown): ValidationResult<number> {
	if (
		typeof value !== "number" ||
		!Number.isInteger(value) ||
		value < MIN_SORT_ORDER ||
		value > MAX_SORT_ORDER
	) {
		return {
			ok: false,
			error: `sortOrder must be an integer between ${MIN_SORT_ORDER} and ${MAX_SORT_ORDER}.`,
		};
	}

	return { ok: true, data: value };
}

function parseQuickLinkFields(body: unknown): ValidationResult<UpdateQuickLinkInput> {
	if (!isObject(body)) {
		return { ok: false, error: "Request body must be a JSON object." };
	}

	const titleResult = validateQuickLinkTitle(
		Object.hasOwn(body, "title")
			? Object.getOwnPropertyDescriptor(body, "title")?.value
			: undefined,
	);
	if (!titleResult.ok) {
		return titleResult;
	}

	const titleEsResult = validateOptionalQuickLinkTitle(
		Object.hasOwn(body, "titleEs")
			? Object.getOwnPropertyDescriptor(body, "titleEs")?.value
			: undefined,
	);
	if (!titleEsResult.ok) {
		return titleEsResult;
	}

	const urlResult = validateQuickLinkUrl(
		Object.hasOwn(body, "url") ? Object.getOwnPropertyDescriptor(body, "url")?.value : undefined,
	);
	if (!urlResult.ok) {
		return urlResult;
	}

	const rawSortOrder: unknown = Object.hasOwn(body, "sortOrder")
		? Object.getOwnPropertyDescriptor(body, "sortOrder")?.value
		: undefined;
	if (rawSortOrder !== undefined) {
		const sortOrderResult = validateSortOrder(rawSortOrder);
		if (!sortOrderResult.ok) {
			return sortOrderResult;
		}
		return {
			ok: true,
			data: {
				title: titleResult.data,
				titleEs: titleEsResult.data,
				url: urlResult.data,
				sortOrder: sortOrderResult.data,
			},
		};
	}

	return {
		ok: true,
		data: {
			title: titleResult.data,
			titleEs: titleEsResult.data,
			url: urlResult.data,
		},
	};
}

export function parseCreateQuickLinkInput(body: unknown): ValidationResult<CreateQuickLinkInput> {
	const parsed = parseQuickLinkFields(body);
	if (!parsed.ok) {
		return parsed;
	}

	return {
		ok: true,
		data: {
			title: parsed.data.title,
			titleEs: parsed.data.titleEs,
			url: parsed.data.url,
			sortOrder: parsed.data.sortOrder ?? 0,
		},
	};
}

export function parseUpdateQuickLinkInput(body: unknown): ValidationResult<UpdateQuickLinkInput> {
	return parseQuickLinkFields(body);
}

export async function listQuickLinks(db: AppDb): Promise<Array<QuickLinkRecord>> {
	const rows = await db
		.select()
		.from(quickLinks)
		.orderBy(asc(quickLinks.sortOrder), asc(quickLinks.createdAt), asc(quickLinks.id));

	return rows.map((row) => serializeQuickLink(row));
}

export async function createQuickLink(
	db: AppDb,
	input: CreateQuickLinkInput,
): Promise<QuickLinkRecord> {
	const now = new Date();
	const [created] = await db
		.insert(quickLinks)
		.values({
			title: input.title,
			titleEs: input.titleEs,
			url: input.url,
			sortOrder: input.sortOrder,
			createdAt: now,
			updatedAt: now,
		})
		.returning();

	return serializeQuickLink(created);
}

export async function updateQuickLink(
	db: AppDb,
	id: string,
	input: UpdateQuickLinkInput,
): Promise<QuickLinkRecord | null> {
	const now = new Date();
	const [updated] = await db
		.update(quickLinks)
		.set({
			title: input.title,
			titleEs: input.titleEs,
			url: input.url,
			updatedAt: now,
			...(input.sortOrder === undefined ? null : { sortOrder: input.sortOrder }),
		})
		.where(eq(quickLinks.id, id))
		.returning();

	return updated ? serializeQuickLink(updated) : null;
}

export async function deleteQuickLink(db: AppDb, id: string): Promise<boolean> {
	const deleted = await db
		.delete(quickLinks)
		.where(eq(quickLinks.id, id))
		.returning({ id: quickLinks.id });

	return deleted.length > 0;
}
