import { Hono } from "hono";
import { getDb } from "../db/index.ts";
import { getAuthenticatedMember } from "../lib/auth.ts";
import { hasRole } from "../lib/members.ts";
import {
	createQuickLink,
	deleteQuickLink,
	isValidQuickLinkId,
	listQuickLinks,
	parseCreateQuickLinkInput,
	parseUpdateQuickLinkInput,
	updateQuickLink,
} from "../lib/quicklinks.ts";

export const quickLinksRoutes = new Hono();

async function parseJsonBody(
	request: Request,
): Promise<{ ok: true; data: unknown } | { ok: false }> {
	try {
		return { ok: true, data: await request.json() };
	} catch {
		return { ok: false };
	}
}

async function requirePortalAdmin(headers: Headers) {
	const authContext = await getAuthenticatedMember(headers);
	if (!authContext) {
		return { ok: false as const, status: 401 as const, error: "Unauthorized" };
	}

	if (!hasRole(authContext.member.roles, "portal-admin")) {
		return { ok: false as const, status: 403 as const, error: "Forbidden" };
	}

	return { ok: true as const, authContext };
}

quickLinksRoutes.get("/", async (c) => {
	const authContext = await getAuthenticatedMember(c.req.raw.headers);
	if (!authContext) {
		return c.json({ error: "Unauthorized" }, 401);
	}

	const quickLinks = await listQuickLinks(getDb());
	return c.json({ quickLinks });
});

quickLinksRoutes.post("/", async (c) => {
	const auth = await requirePortalAdmin(c.req.raw.headers);
	if (!auth.ok) {
		return c.json({ error: auth.error }, auth.status);
	}

	const body = await parseJsonBody(c.req.raw);
	if (!body.ok) {
		return c.json({ error: "Invalid JSON body" }, 400);
	}

	const parsed = parseCreateQuickLinkInput(body.data);
	if (!parsed.ok) {
		return c.json({ error: parsed.error }, 400);
	}

	const quickLink = await createQuickLink(getDb(), parsed.data);
	return c.json({ quickLink }, 201);
});

quickLinksRoutes.put("/:id", async (c) => {
	const auth = await requirePortalAdmin(c.req.raw.headers);
	if (!auth.ok) {
		return c.json({ error: auth.error }, auth.status);
	}

	const id = c.req.param("id");
	if (!isValidQuickLinkId(id)) {
		return c.json({ error: "Invalid quick link ID" }, 400);
	}

	const body = await parseJsonBody(c.req.raw);
	if (!body.ok) {
		return c.json({ error: "Invalid JSON body" }, 400);
	}

	const parsed = parseUpdateQuickLinkInput(body.data);
	if (!parsed.ok) {
		return c.json({ error: parsed.error }, 400);
	}

	const quickLink = await updateQuickLink(getDb(), id, parsed.data);
	if (!quickLink) {
		return c.json({ error: "Quick link not found" }, 404);
	}

	return c.json({ quickLink });
});

quickLinksRoutes.delete("/:id", async (c) => {
	const auth = await requirePortalAdmin(c.req.raw.headers);
	if (!auth.ok) {
		return c.json({ error: auth.error }, auth.status);
	}

	const id = c.req.param("id");
	if (!isValidQuickLinkId(id)) {
		return c.json({ error: "Invalid quick link ID" }, 400);
	}

	const deleted = await deleteQuickLink(getDb(), id);
	if (!deleted) {
		return c.json({ error: "Quick link not found" }, 404);
	}

	return c.json({ deleted: true, id });
});
