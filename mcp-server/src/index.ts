/**
 * Bun-Server-Einstiegspunkt für den Fulcrum MCP-Server (lokal & Coolify).
 *
 * WAS: Lädt die Umgebungskonfiguration und startet den HTTP-Server via `Bun.serve`.
 * WARUM: Trennt den Prozess-Lifecycle sauber von der testbaren Hono-App (`app.ts`).
 * WIE: Validiert beim Start alle Env-Variablen (`loadConfig`) und bindet den
 *      konfigurierten Port (Standard: 3000).
 */

import { createApp } from "./app";
import { loadConfig } from "./config";

const config = loadConfig();
const app = createApp(config);

const server = Bun.serve({
	port: config.port,
	fetch: app.fetch,
});

console.log(
	`Fulcrum MCP server listening on http://0.0.0.0:${server.port} (public: ${config.mcpPublicUrl})`,
);
