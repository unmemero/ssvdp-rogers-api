import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "ssvdp-rogers-api",
		entrypoint,
		compatibilityDate: "2026-12-20",
		compatibilityFlags: ["nodejs_compat"],
		observability: {
			enabled: true,
			traces: { enabled: true },
		},
		env: {
			DB: bindings.d1({
				id: "9e59cb0d-900c-4cc6-b56c-af79a013b2d6",
				name: "ssvdp-rogers-db",
			}),
			BETTER_AUTH_URL: bindings.secret(),
			BETTER_AUTH_SECRET: bindings.secret(),
			GOOGLE_CLIENT_ID: bindings.secret(),
			GOOGLE_CLIENT_SECRET: bindings.secret(),
			RESEND_API_KEY: bindings.secret(),
			EMAIL_FROM: bindings.secret(),
			TURNSTILE_SECRET_KEY: bindings.secret(),
			ALLOWED_ORIGINS: bindings.secret(),
			COOKIE_DOMAIN: bindings.secret(),
			LOCAL_TEST: bindings.secret(),
		},
	},
});
