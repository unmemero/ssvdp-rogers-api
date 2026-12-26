import { Hono } from "hono";
import { getDb } from "../db/index.ts";
import { requireMember } from "../lib/members.ts";
import {
	createQuickLink,
	deleteQuickLink,
	isValidQuickLinkId,
	listQuickLinks,
	parseCreateQuickLinkInput,
	parseUpdateQuickLinkInput,
	updateQuickLink,
} from "../lib/quicklinks.ts";
import { parseJsonBody } from "../lib/validation.ts";

export const quickLinksRoutes = new Hono();

quickLinksRoutes.get("/", async (c) => {
	const auth = await requireMember(c.req.raw.headers);
	if (!auth.ok) {
		return c.json({ error: auth.error }, auth.status);
	}

	const quickLinks = await listQuickLinks(getDb());
	return c.json({ quickLinks });
});

quickLinksRoutes.post("/", async (c) => {
	const auth = await requireMember(c.req.raw.headers, ["portal-admin"]);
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
	const auth = await requireMember(c.req.raw.headers, ["portal-admin"]);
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
	const auth = await requireMember(c.req.raw.headers, ["portal-admin"]);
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
