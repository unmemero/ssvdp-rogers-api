import { env } from "cloudflare:workers";
import { normalizeEmail } from "./validation.ts";

const DEFAULT_FROM = "SVdP Rogers <no-reply@society-svdp-rogers.org>";

export interface SendEmailParams {
	to: string;
	subject: string;
	text: string;
	html?: string;
	resendApiKey?: string;
	fromAddress?: string;
}

export async function sendEmail({
	to,
	subject,
	text,
	html,
	resendApiKey,
	fromAddress,
}: SendEmailParams): Promise<void> {
	const recipient = normalizeEmail(to);
	if (!recipient) {
		throw new Error("Missing or invalid recipient email");
	}

	const cleanSubject = subject.trim();
	if (!cleanSubject) {
		throw new Error("Missing email subject");
	}

	const cleanText = text.trim();
	if (!cleanText) {
		throw new Error("Missing email body");
	}

	const cleanHtml = html?.trim();

	if (env.LOCAL_TEST === "true") {
		console.log(`[DEV EMAIL] to=${recipient} subject=${cleanSubject}`);
		return;
	}

	const apiKey = resendApiKey?.trim();
	if (!apiKey) {
		throw new Error("Missing Resend API key");
	}

	const from = fromAddress?.trim() || DEFAULT_FROM;

	const response = await fetch("https://api.resend.com/emails", {
		method: "POST",
		headers: {
			Authorization: `Bearer ${apiKey}`,
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			from,
			to: [recipient],
			subject: cleanSubject,
			text: cleanText,
			...(cleanHtml ? { html: cleanHtml } : null),
		}),
	});

	if (!response.ok) {
		const errorText = await response.text();
		throw new Error(`Resend API error (${response.status}): ${errorText}`);
	}
}
