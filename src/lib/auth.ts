import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { emailOTP } from "better-auth/plugins";
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { dbSchema, getDb } from "../db/index.ts";
import { user } from "../db/schema.ts";
import { sendEmail } from "./email.ts";
import { getAllowedOrigins, getRequiredCookieDomain } from "./env.ts";
import { findActiveMemberByEmail } from "./members.ts";
import { normalizeEmail } from "./validation.ts";

const SEVEN_DAYS_SECONDS = 60 * 60 * 24 * 7;
const ONE_DAY_SECONDS = 60 * 60 * 24;
const OTP_CODE_PATTERN = /^\d{4,8}$/;

export interface SendOtpEmailParams {
	email: string;
	otp: string;
	resendApiKey?: string;
	fromAddress?: string;
}

export async function sendOtpEmail({
	email,
	otp,
	resendApiKey,
	fromAddress,
}: SendOtpEmailParams): Promise<void> {
	const code = otp.trim();
	if (!OTP_CODE_PATTERN.test(code)) {
		throw new Error("Invalid OTP format");
	}

	await sendEmail({
		to: email,
		subject: "Your SVdP Rogers Member Portal sign-in code",
		text: `Your 6-digit sign-in code is ${code}. It expires in 10 minutes. If you did not request this code, you can ignore this email.`,
		html: `<p>Your 6-digit sign-in code is <strong style="font-size:1.25rem;letter-spacing:0.15em;">${code}</strong>.</p><p>It expires in 10 minutes. If you did not request this code, you can ignore this email.</p>`,
		resendApiKey,
		fromAddress,
	});
}

export function createAuth() {
	const db = getDb();
	const isLocalTest = env.LOCAL_TEST === "true";

	return betterAuth({
		database: drizzleAdapter(db, {
			provider: "sqlite",
			schema: dbSchema,
		}),
		secret: env.BETTER_AUTH_SECRET,
		baseURL: env.BETTER_AUTH_URL,
		trustedOrigins: getAllowedOrigins(),
		session: {
			expiresIn: SEVEN_DAYS_SECONDS,
			updateAge: ONE_DAY_SECONDS,
		},
		account: {
			encryptOAuthTokens: true,
		},
		advanced: {
			useSecureCookies: !isLocalTest,
			crossSubDomainCookies: isLocalTest
				? undefined
				: {
						enabled: true,
						domain: getRequiredCookieDomain(),
					},
		},
		socialProviders: {
			google: {
				clientId: env.GOOGLE_CLIENT_ID,
				clientSecret: env.GOOGLE_CLIENT_SECRET,
			},
		},
		plugins: [
			emailOTP({
				otpLength: 6,
				expiresIn: 600,
				storeOTP: "hashed",
				rateLimit: {
					window: 180,
					max: 1,
				},
				sendVerificationOTP: async ({ email, otp }) => {
					const member = await findActiveMemberByEmail(db, email);
					if (!member) {
						return;
					}

					if (isLocalTest) {
						const timestamp = new Date().toISOString();
						console.log(`[${timestamp}] OTP code for testing ${otp}`);
						return;
					}

					await sendOtpEmail({
						email: member.email,
						otp,
						resendApiKey: env.RESEND_API_KEY,
						fromAddress: env.EMAIL_FROM,
					});
				},
			}),
		],
		databaseHooks: {
			user: {
				create: {
					before: async (newUser) => {
						const normalizedEmail = normalizeEmail(newUser.email);
						if (!normalizedEmail) {
							throw new APIError("BAD_REQUEST", {
								message: "Invalid email address.",
							});
						}

						const member = await findActiveMemberByEmail(db, normalizedEmail);
						if (!member) {
							throw new APIError("FORBIDDEN", {
								message: "Access is restricted to approved conference members.",
							});
						}

						return {
							data: {
								...newUser,
								email: normalizedEmail,
								name: newUser.name?.trim() || member.displayName,
							},
						};
					},
				},
			},
			session: {
				create: {
					before: async (newSession) => {
						const users = await db
							.select({ email: user.email })
							.from(user)
							.where(eq(user.id, newSession.userId))
							.limit(1);

						const existingUser = users[0];
						if (!existingUser) {
							throw new APIError("FORBIDDEN", {
								message: "Member account not found.",
							});
						}

						const member = await findActiveMemberByEmail(db, existingUser.email);
						if (!member) {
							throw new APIError("FORBIDDEN", {
								message: "Member access has been deactivated.",
							});
						}

						return { data: newSession };
					},
				},
			},
		},
	});
}

export async function getAuthenticatedMember(headers: Headers) {
	const result = await createAuth().api.getSession({ headers });
	if (!result) {
		return null;
	}

	const member = await findActiveMemberByEmail(getDb(), result.user.email);
	if (!member) {
		return null;
	}

	return {
		session: result.session,
		user: result.user,
		member,
	};
}
