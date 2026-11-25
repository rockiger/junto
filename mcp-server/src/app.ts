/**
 * Hono-HTTP-Applikation für den Fulcrum MCP-Server.
 *
 * WAS: Verdrahtet Healthcheck, CORS, die OAuth-2.1-Routen und den geschützten
 *      Streamable-HTTP-Endpunkt `/mcp`.
 * WARUM: Die Trennung von `app.ts` und `index.ts` erlaubt es, die komplette
 *        HTTP- und MCP-Pipeline in `bun test` direkt über `app.request(...)`
 *        ohne Port-Bindung zu testen.
 * WIE: Prüft bei jedem `/mcp`-Request das Bearer-Token (`unsealToken`), sendet
 *      bei fehlendem/ungültigem Token einen RFC-9728-konformen `401`-Header
 *      und bedient gültige Requests über einen stateless
 *      `WebStandardStreamableHTTPServerTransport`.
 */

import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { Hono } from "hono";
import { cors } from "hono/cors";
import type { ServerConfig } from "./config";
import { type AccessTokenPayload, unsealToken } from "./crypto/tokens";
import { type DriveClient, GoogleDriveClient } from "./drive/client";
import { FulcrumWikiService } from "./drive/wikiService";
import { createFulcrumMcpServer } from "./mcp/server";
import { createOAuthRoutes, type FetchFn } from "./oauth/routes";

export interface CreateAppOptions {
	fetchImpl?: FetchFn;
	driveClientFactory?: (
		payload: AccessTokenPayload,
		config: ServerConfig,
	) => DriveClient;
}

/**
 * Erstellt die vollständig konfigurierte Hono-App (ohne Server-Start).
 */
export function createApp(
	config: ServerConfig,
	options: CreateAppOptions = {},
): Hono {
	const fetchImpl = options.fetchImpl ?? fetch;
	const driveClientFactory =
		options.driveClientFactory ??
		((payload, cfg) =>
			new GoogleDriveClient(
				{
					accessToken: payload.googleAccessToken,
					refreshToken: payload.googleRefreshToken,
					expiresAt: payload.googleExpiresAt,
				},
				cfg,
				fetchImpl,
			));

	const app = new Hono();

	// CORS für Web-basierte MCP-Clients (Claude.ai, MCP Inspector, etc.)
	app.use(
		"*",
		cors({
			origin: "*",
			allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
			allowHeaders: [
				"Authorization",
				"Content-Type",
				"Accept",
				"Mcp-Session-Id",
				"MCP-Protocol-Version",
			],
			exposeHeaders: ["WWW-Authenticate", "Mcp-Session-Id"],
		}),
	);

	app.get("/health", (c) =>
		c.json({ status: "ok", service: "fulcrum-mcp-server" }),
	);

	app.get("/", (c) =>
		c.json({
			name: "Fulcrum Wiki MCP Server",
			mcpEndpoint: `${config.mcpPublicUrl}/mcp`,
			appUrl: config.fulcrumAppUrl,
		}),
	);

	// OAuth 2.1 Discovery, DCR, Consent-Screen, Callback & Token-Endpunkt
	app.route("/", createOAuthRoutes(config, fetchImpl));

	// Geschützter MCP Streamable-HTTP-Endpunkt (stateless)
	app.all("/mcp", async (c) => {
		const authHeader = c.req.header("authorization") ?? "";
		const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
		const rawToken = bearerMatch?.[1]?.trim() ?? "";

		const tokenPayload = rawToken
			? await unsealToken(rawToken, "access_token", config.tokenSecret)
			: null;

		if (!tokenPayload) {
			const resourceMetadataUrl = `${config.mcpPublicUrl}/.well-known/oauth-protected-resource/mcp`;
			c.header(
				"WWW-Authenticate",
				`Bearer resource_metadata="${resourceMetadataUrl}"`,
			);
			return c.json(
				{
					error: "unauthorized",
					error_description: "Valid Bearer access token required",
				},
				401,
			);
		}

		const driveClient = driveClientFactory(tokenPayload, config);
		const wikiService = new FulcrumWikiService(
			driveClient,
			config.fulcrumAppUrl,
		);
		const mcpServer = createFulcrumMcpServer({
			wikiService,
			mode: tokenPayload.mode,
		});

		const transport = new WebStandardStreamableHTTPServerTransport({
			sessionIdGenerator: undefined,
			enableJsonResponse: true,
		});

		try {
			await mcpServer.connect(transport);
			return await transport.handleRequest(c.req.raw);
		} finally {
			await mcpServer.close();
		}
	});

	return app;
}
