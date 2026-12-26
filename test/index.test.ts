import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import { sendOtpEmail } from "../src/lib/auth.ts";
import { parseAllowedOrigins } from "../src/lib/env.ts";
import { parseRoles, serializeRoles, validateRoles } from "../src/lib/members.ts";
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
				" https://members.svdprogers.org/ , http://localhost:5173, javascript:alert(1), https://members.svdprogers.org ",
			),
		).toEqual(["https://members.svdprogers.org", "http://localhost:5173"]);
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
});
