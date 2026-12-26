import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { account, members, quickLinks, session, user, verification } from "./schema.ts";

export const dbSchema = {
	user,
	session,
	account,
	verification,
	members,
	quickLinks,
};

export function getDb() {
	return drizzle(env.DB, { schema: dbSchema });
}

export type AppDb = ReturnType<typeof getDb>;
