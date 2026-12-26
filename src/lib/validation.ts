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

export function maskEmail(email: string): string {
	const [local, domain] = email.split("@");
	if (local.length <= 2) {
		return `***@${domain}`;
	}
	return `${local.slice(0, 2)}***@${domain}`;
}
