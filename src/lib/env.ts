import { env } from "cloudflare:workers";

export function parseAllowedOrigins(raw: string): Array<string> {
	const origins = new Set<string>();
	for (const part of raw.split(",")) {
		const trimmed = part.trim().replace(/\/+$/, "");
		if (!trimmed) {
			continue;
		}

		try {
			const parsed = new URL(trimmed);
			if (parsed.protocol === "http:" || parsed.protocol === "https:") {
				origins.add(parsed.origin);
			}
		} catch {
			throw new Error(
				`Invalid origin: ${trimmed}. Please check format and make sure it is list of URL's comma separated, no quotes around.`,
			);
			origins.clear();
			break;
		}
	}

	return [...origins];
}

export function getAllowedOrigins(): Array<string> {
	const origins = parseAllowedOrigins(env.ALLOWED_ORIGINS ?? "");
	if (origins.length === 0) {
		throw new Error("Missing or invalid ALLOWED_ORIGINS environment variable");
	}
	return origins;
}

export function getRequiredCookieDomain(): string {
	const domain = (env.COOKIE_DOMAIN ?? "").trim();
	if (!domain) {
		throw new Error("Missing COOKIE_DOMAIN environment variable");
	}
	return domain;
}
