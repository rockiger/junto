/**
 * Laufzeitkonfiguration des Fulcrum MCP-Servers.
 *
 * WAS: Liest und validiert alle erforderlichen Umgebungsvariablen beim Start.
 * WARUM: Fehlkonfigurationen (z. B. fehlendes Google Secret oder zu kurzes
 *        Token-Secret) sollen sofort beim Container-Start auffallen statt erst
 *        während eines OAuth-Flows.
 * WIE: Nutzt ein Zod-Schema über `process.env`, entfernt abschließende Slashes
 *      bei Basis-URLs und gibt ein unveränderliches Config-Objekt zurück.
 */

import { z } from "zod";

const DEFAULT_DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";

const envSchema = z.object({
	PORT: z.coerce.number().int().min(1).max(65535).default(3000),
	MCP_PUBLIC_URL: z.string().url("MCP_PUBLIC_URL must be a valid URL"),
	FULCRUM_APP_URL: z
		.string()
		.url("FULCRUM_APP_URL must be a valid URL")
		.default("https://fulcrum.wiki"),
	GOOGLE_CLIENT_ID: z.string().min(1, "GOOGLE_CLIENT_ID is required"),
	GOOGLE_CLIENT_SECRET: z.string().min(1, "GOOGLE_CLIENT_SECRET is required"),
	MCP_TOKEN_SECRET: z
		.string()
		.min(32, "MCP_TOKEN_SECRET must be at least 32 characters long"),
	GOOGLE_DRIVE_SCOPE: z.string().min(1).default(DEFAULT_DRIVE_SCOPE),
});

export interface ServerConfig {
	readonly port: number;
	readonly mcpPublicUrl: string;
	readonly fulcrumAppUrl: string;
	readonly googleClientId: string;
	readonly googleClientSecret: string;
	readonly tokenSecret: string;
	readonly googleDriveScope: string;
}

/**
 * Entfernt abschließende Slashes, damit URL-Zusammensetzungen wie
 * `${mcpPublicUrl}/oauth/callback` keine doppelten Slashes erzeugen.
 */
function stripTrailingSlashes(url: string): string {
	return url.replace(/\/+$/, "");
}

/**
 * Parst und validiert die Server-Konfiguration aus dem übergebenen Env-Objekt.
 */
export function loadConfig(
	env: Record<string, string | undefined> = process.env,
): ServerConfig {
	const parsed = envSchema.parse(env);

	return Object.freeze({
		port: parsed.PORT,
		mcpPublicUrl: stripTrailingSlashes(parsed.MCP_PUBLIC_URL),
		fulcrumAppUrl: stripTrailingSlashes(parsed.FULCRUM_APP_URL),
		googleClientId: parsed.GOOGLE_CLIENT_ID,
		googleClientSecret: parsed.GOOGLE_CLIENT_SECRET,
		tokenSecret: parsed.MCP_TOKEN_SECRET,
		googleDriveScope: parsed.GOOGLE_DRIVE_SCOPE,
	});
}
