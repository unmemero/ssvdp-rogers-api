import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { account, members, session, user, verification } from "./schema.ts";

export const dbSchema = {
	user,
	session,
	account,
	verification,
	members,
};

export function getDb() {
	return drizzle(env.DB, { schema: dbSchema });
}

export type AppDb = ReturnType<typeof getDb>;
