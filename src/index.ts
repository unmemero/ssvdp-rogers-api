import { Hono } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { createAuth, getAuthenticatedMember } from "./lib/auth.ts";
import { getAllowedOrigins } from "./lib/env.ts";
import { quickLinksRoutes } from "./routes/quicklinks.ts";

const app = new Hono();

app.use("*", secureHeaders());

app.use(
	"/api/*",
	cors({
		origin: (requestOrigin) => (getAllowedOrigins().includes(requestOrigin) ? requestOrigin : ""),
		allowHeaders: ["Content-Type", "Authorization"],
		allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
		credentials: true,
	}),
);

// Generic API description
app.get("/", (c) =>
	c.json({
		service: "ssvdp-rogers-api",
		description: "SVdP Rogers Conference API",
	}),
);

// Health check endpoint
app.get("/api/health", (c) => {
	return c.json({ status: "ok" });
});

// Better Auth handles Google OAuth, Email OTP, sign-out, session, etc.
app.all("/api/auth/*", (c) => createAuth().handler(c.req.raw));

// Protected endpoint returning verified member profile and conference roles
app.get("/api/me", async (c) => {
	const authContext = await getAuthenticatedMember(c.req.raw.headers);

	if (!authContext) {
		return c.json({ authenticated: false }, 401);
	}

	return c.json({
		authenticated: true,
		user: {
			id: authContext.user.id,
			memberId: authContext.member.id,
			email: authContext.user.email,
			name: authContext.user.name,
			image: authContext.user.image,
			displayName: authContext.member.displayName,
			phone: authContext.member.phone,
			roles: authContext.member.roles,
		},
	});
});

app.route("/api/quicklinks", quickLinksRoutes);

export default app;
