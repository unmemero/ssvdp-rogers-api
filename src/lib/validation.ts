const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 254;

export function isValidEmail(email: string): boolean {
	const trimmed = email.trim();
	return trimmed.length > 0 && trimmed.length <= MAX_EMAIL_LENGTH && EMAIL_PATTERN.test(trimmed);
}

export function normalizeEmail(email: string): string | null {
	const normalized = email.trim().toLowerCase();
	if (!isValidEmail(normalized)) {
		return null;
	}
	return normalized;
}

export type ValidationResult<T> = { ok: true; data: T } | { ok: false; error: string };

export function isObject(value: unknown): value is object {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function hasControlChars(value: string): boolean {
	for (let i = 0; i < value.length; i += 1) {
		const code = value.charCodeAt(i);
		if (code < 0x20 || code === 0x7f) {
			return true;
		}
	}
	return false;
}

export async function parseJsonBody(
	request: Request,
): Promise<{ ok: true; data: unknown } | { ok: false }> {
	try {
		return { ok: true, data: await request.json() };
	} catch {
		return { ok: false };
	}
}

export function maskEmail(email: string): string {
	const [local, domain] = email.split("@");
	if (local.length <= 2) {
		return `***@${domain}`;
	}
	return `${local.slice(0, 2)}***@${domain}`;
}
