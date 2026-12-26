import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import { getDb } from "../src/db/index.ts";
import { sendOtpEmail } from "../src/lib/auth.ts";
import { parseAllowedOrigins } from "../src/lib/env.ts";
import { hasRole, parseRoles, serializeRoles, validateRoles } from "../src/lib/members.ts";
import {
	createQuickLink,
	deleteQuickLink,
	isValidQuickLinkId,
	listQuickLinks,
	parseCreateQuickLinkInput,
	parseUpdateQuickLinkInput,
	updateQuickLink,
} from "../src/lib/quicklinks.ts";
import { isValidEmail, maskEmail, normalizeEmail } from "../src/lib/validation.ts";

describe("ssvdp-rogers-api", () => {
	it("returns generic API description and security headers at /", async () => {
		const response = await exports.default.fetch("https://example.com/");
		expect(response.status).toBe(200);
		expect(response.headers.get("x-content-type-options")).toBe("nosniff");
		expect(await response.json()).toEqual({
			service: "ssvdp-rogers-api",
			description: "SVdP Rogers Conference API",
		});
	});

	it("returns ok from /api/health", async () => {
		const response = await exports.default.fetch("https://example.com/api/health");
		expect(response.status).toBe(200);
		expect(await response.json()).toEqual({ status: "ok" });
	});

	it("returns 401 from /api/me when unauthenticated", async () => {
		const response = await exports.default.fetch("https://example.com/api/me");
		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({ authenticated: false });
	});

	it("returns 401 from /api/quicklinks endpoints when unauthenticated", async () => {
		const getRes = await exports.default.fetch("https://example.com/api/quicklinks");
		expect(getRes.status).toBe(401);

		const postRes = await exports.default.fetch("https://example.com/api/quicklinks", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ title: "Test", url: "https://example.com" }),
		});
		expect(postRes.status).toBe(401);

		const putRes = await exports.default.fetch(
			"https://example.com/api/quicklinks/ql_000000000000",
			{
				method: "PUT",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ title: "Updated", url: "/schedule" }),
			},
		);
		expect(putRes.status).toBe(401);

		const deleteRes = await exports.default.fetch(
			"https://example.com/api/quicklinks/ql_000000000000",
			{
				method: "DELETE",
			},
		);
		expect(deleteRes.status).toBe(401);
	});
});

describe("validation helpers", () => {
	it("validates email structure", () => {
		expect(isValidEmail("Maria.Lopez@gmail.com")).toBe(true);
		expect(isValidEmail("")).toBe(false);
		expect(isValidEmail("not-an-email")).toBe(false);
		expect(isValidEmail("a@b")).toBe(false);
		expect(isValidEmail("has space@example.com")).toBe(false);
	});

	it("normalizes valid emails and returns null for invalid ones", () => {
		expect(normalizeEmail("  Maria.Lopez@Gmail.COM ")).toBe("maria.lopez@gmail.com");
		expect(normalizeEmail("")).toBeNull();
		expect(normalizeEmail("not-an-email")).toBeNull();
		expect(normalizeEmail("a@b")).toBeNull();
		expect(normalizeEmail("has space@example.com")).toBeNull();
	});

	it("masks emails for logging", () => {
		expect(maskEmail("fafagm99@gmail.com")).toBe("fa***@gmail.com");
		expect(maskEmail("ab@example.com")).toBe("***@example.com");
		expect(maskEmail("a@example.com")).toBe("***@example.com");
	});
});

describe("env helpers", () => {
	it("parses valid allowed origins and ignores invalid schemes", () => {
		expect(
			parseAllowedOrigins(
				" https://members.society-svdp-rogers.org/ , http://localhost:5173, javascript:alert(1), https://members.society-svdp-rogers.org ",
			),
		).toEqual(["https://members.society-svdp-rogers.org", "http://localhost:5173"]);
		expect(parseAllowedOrigins("")).toEqual([]);
	});

	it("throws on malformed origin URLs", () => {
		expect(() => parseAllowedOrigins("http://localhost:5173, not-a-url")).toThrow(
			/Invalid origin: not-a-url/,
		);
	});
});

describe("email helpers", () => {
	it("rejects non-numeric or HTML-injection OTP values", async () => {
		await expect(
			sendOtpEmail({
				email: "member@example.com",
				otp: "<script>alert(1)</script>",
			}),
		).rejects.toThrow(/Invalid OTP format/);
		await expect(
			sendOtpEmail({
				email: "member@example.com",
				otp: "",
			}),
		).rejects.toThrow(/Invalid OTP format/);
	});
});

describe("members helpers", () => {
	it("parses valid conference roles and deduplicates them", () => {
		expect(parseRoles('["member","treasurer","member","call-intake"]')).toEqual([
			"member",
			"treasurer",
			"call-intake",
		]);
	});

	it("validates roles, deduplicates, and rejects invalid or empty arrays", () => {
		expect(validateRoles(["member", "treasurer", "member"])).toEqual(["member", "treasurer"]);
		expect(() => validateRoles([])).toThrow(/At least one valid role/);
		expect(() => validateRoles(["superadmin"])).toThrow(/Invalid role value/);
		expect(() => validateRoles([123])).toThrow(/Invalid role value/);
		expect(() => validateRoles([null])).toThrow(/Invalid role value/);
	});

	it("throws on invalid, empty, or malformed role payloads", () => {
		expect(() => parseRoles('["superadmin"]')).toThrow(/Invalid role/);
		expect(() => parseRoles('["member","ghost"]')).toThrow(/Invalid role/);
		expect(() => parseRoles("[]")).toThrow(/At least one valid role/);
		expect(() => parseRoles("not-json")).toThrow(/Invalid roles JSON/);
		expect(() => parseRoles(String.raw`[\"member\"]`)).toThrow(/escaped quotes/);
		expect(() => parseRoles('{"role":"treasurer"}')).toThrow(/JSON array/);
	});

	it("serializes valid roles cleanly and rejects empty arrays", () => {
		expect(serializeRoles(["member", "treasurer", "member"])).toBe('["member","treasurer"]');
		expect(() => serializeRoles([])).toThrow(/At least one valid role/);
	});

	it("checks role membership with hasRole", () => {
		expect(hasRole(["member", "portal-admin"], "portal-admin")).toBe(true);
		expect(hasRole(["member", "president"], "portal-admin")).toBe(false);
		expect(hasRole([], "member")).toBe(false);
	});
});

describe("quick links helpers", () => {
	it("validates quick link IDs", () => {
		expect(isValidQuickLinkId("ql_abc123def456")).toBe(true);
		expect(isValidQuickLinkId("custom-id_1")).toBe(false);
		expect(isValidQuickLinkId("ql_123")).toBe(false);
		expect(isValidQuickLinkId("ql_ABC123DEF456")).toBe(false);
		expect(isValidQuickLinkId("ql_gggggggggggg")).toBe(false);
		expect(isValidQuickLinkId("")).toBe(false);
		expect(isValidQuickLinkId("bad/id")).toBe(false);
		expect(isValidQuickLinkId("a".repeat(65))).toBe(false);
	});

	it("validates create and update payloads and blocks unsafe URLs", () => {
		expect(
			parseCreateQuickLinkInput({
				title: "  ServWare  ",
				url: " https://servware.org ",
			}),
		).toEqual({
			ok: true,
			data: {
				title: "ServWare",
				titleEs: null,
				url: "https://servware.org",
				sortOrder: 0,
			},
		});

		expect(
			parseCreateQuickLinkInput({
				title: "Schedule",
				titleEs: "  Horarios  ",
				url: "/schedule",
				sortOrder: 2,
			}),
		).toEqual({
			ok: true,
			data: {
				title: "Schedule",
				titleEs: "Horarios",
				url: "/schedule",
				sortOrder: 2,
			},
		});

		expect(
			parseCreateQuickLinkInput({
				title: "Blank ES",
				titleEs: "   ",
				url: "/schedule",
			}),
		).toEqual({
			ok: true,
			data: {
				title: "Blank ES",
				titleEs: null,
				url: "/schedule",
				sortOrder: 0,
			},
		});

		expect(
			parseCreateQuickLinkInput({
				title: "Local",
				url: "http://localhost:5173/schedule",
			}).ok,
		).toBe(true);

		expect(parseCreateQuickLinkInput({ title: "XSS", url: "javascript:alert(1)" }).ok).toBe(false);
		expect(parseCreateQuickLinkInput({ title: "Data", url: "data:text/html,hi" }).ok).toBe(false);
		expect(parseCreateQuickLinkInput({ title: "ProtoRel", url: "//evil.example" }).ok).toBe(false);
		expect(parseCreateQuickLinkInput({ title: "Backslash", url: String.raw`/\evil` }).ok).toBe(
			false,
		);
		expect(
			parseCreateQuickLinkInput({ title: "Creds", url: "https://user:pass@example.com" }).ok,
		).toBe(false);
		expect(parseCreateQuickLinkInput({ title: "Space", url: "https://example.com/a b" }).ok).toBe(
			false,
		);
		expect(parseCreateQuickLinkInput({ title: "   ", url: "https://example.com" }).ok).toBe(false);
		expect(
			parseCreateQuickLinkInput({ title: "a".repeat(129), url: "https://example.com" }).ok,
		).toBe(false);
		expect(
			parseCreateQuickLinkInput({
				title: "Valid",
				titleEs: "a".repeat(129),
				url: "https://example.com",
			}).ok,
		).toBe(false);
		expect(
			parseCreateQuickLinkInput({
				title: "Valid",
				titleEs: 123,
				url: "https://example.com",
			}).ok,
		).toBe(false);
		expect(
			parseCreateQuickLinkInput({
				title: "Valid",
				titleEs: "Line\nBreak",
				url: "https://example.com",
			}).ok,
		).toBe(false);
		expect(
			parseCreateQuickLinkInput({ title: "Bad order", url: "/schedule", sortOrder: -1 }).ok,
		).toBe(false);
		expect(parseCreateQuickLinkInput({ title: "Float", url: "/schedule", sortOrder: 1.5 }).ok).toBe(
			false,
		);
		expect(
			parseUpdateQuickLinkInput({
				title: "Updated",
				titleEs: null,
				url: "https://society-svdp-rogers.org",
			}),
		).toEqual({
			ok: true,
			data: {
				title: "Updated",
				titleEs: null,
				url: "https://society-svdp-rogers.org",
			},
		});
	});

	it("supports full D1 CRUD and preserves sort order when omitted on update", async () => {
		await env.DB.prepare(
			`CREATE TABLE IF NOT EXISTS quick_links (
				id TEXT PRIMARY KEY DEFAULT ('ql_' || lower(hex(randomblob(6)))),
				title TEXT NOT NULL CHECK (length(trim(title)) > 0),
				title_es TEXT CHECK (title_es IS NULL OR length(trim(title_es)) > 0),
				url TEXT NOT NULL CHECK (length(trim(url)) > 0),
				sort_order INTEGER NOT NULL DEFAULT 0,
				created_at INTEGER NOT NULL DEFAULT (unixepoch()),
				updated_at INTEGER NOT NULL DEFAULT (unixepoch())
			)`,
		).run();
		await env.DB.prepare("DELETE FROM quick_links").run();

		const db = getDb();
		const second = await createQuickLink(db, {
			title: "Schedule",
			titleEs: "Horarios",
			url: "/schedule",
			sortOrder: 20,
		});
		const first = await createQuickLink(db, {
			title: "ServWare",
			titleEs: null,
			url: "https://servware.org",
			sortOrder: 10,
		});

		const initialList = await listQuickLinks(db);
		expect(initialList.map((item) => item.id)).toEqual([first.id, second.id]);
		expect(initialList[0]?.titleEs).toBeNull();
		expect(initialList[1]?.titleEs).toBe("Horarios");

		const updated = await updateQuickLink(db, second.id, {
			title: "Schedule & Signups",
			titleEs: "Horarios e Inscripciones",
			url: "/schedule",
		});
		expect(updated?.title).toBe("Schedule & Signups");
		expect(updated?.titleEs).toBe("Horarios e Inscripciones");
		expect(updated?.sortOrder).toBe(20);

		const cleared = await updateQuickLink(db, second.id, {
			title: "Schedule & Signups",
			titleEs: null,
			url: "/schedule",
		});
		expect(cleared?.titleEs).toBeNull();

		const missingUpdate = await updateQuickLink(db, "ql_000000000000", {
			title: "Missing",
			titleEs: null,
			url: "/missing",
		});
		expect(missingUpdate).toBeNull();

		expect(await deleteQuickLink(db, first.id)).toBe(true);
		expect(await deleteQuickLink(db, first.id)).toBe(false);

		const remaining = await listQuickLinks(db);
		expect(remaining.map((item) => item.id)).toEqual([second.id]);
	});
});
