/**
 * OAuth 2.1 Authorization-Server- und Metadata-Endpunkte für MCP-Clients.
 *
 * WAS: Implementiert RFC 9728 (Protected Resource Metadata), RFC 8414
 *      (Authorization Server Metadata), RFC 7591 (stateless Dynamic Client
 *      Registration), den Read/Write-Zwischen-Screen, den Google-OAuth-Callback
 *      sowie den Token-Endpunkt (`authorization_code` + `refresh_token`).
 * WARUM: MCP-Clients wie Claude.ai, ChatGPT und Cursor verlangen OAuth 2.1 mit
 *        PKCE und DCR, um sich selbstständig per URL mit einem Remote-MCP-Server
 *        zu verbinden.
 * WIE: Kapselt alle kurz- und langlebigen Zustände in AES-256-GCM-versiegelte
 *      Tokens (`tokens.ts`), schützt den Consent-POST per HttpOnly-CSRF-Cookie
 *      und tauscht Codes/Refresh-Tokens direkt gegen Googles Token-Endpoint.
 */

import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { ServerConfig } from "../config";
import {
	type AccessMode,
	generateNonce,
	sealToken,
	unsealToken,
	verifyPkceS256,
} from "../crypto/tokens";
import { renderConsentPage } from "./consentPage";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const CONSENT_COOKIE_NAME = "fulcrum_oauth_tx";

const CONSENT_TTL_SECONDS = 10 * 60; // 10 Minuten für Auswahl + Login-Start
const GOOGLE_STATE_TTL_SECONDS = 10 * 60;
const AUTH_CODE_TTL_SECONDS = 5 * 60;
const ACCESS_TOKEN_TTL_SECONDS = 24 * 60 * 60; // 24 Stunden
const REFRESH_TOKEN_TTL_SECONDS = 90 * 24 * 60 * 60; // 90 Tage

export interface GoogleTokenResponse {
	access_token: string;
	expires_in: number;
	refresh_token?: string;
	scope?: string;
	token_type?: string;
}

export type FetchFn = (
	input: string | URL | Request,
	init?: RequestInit,
) => Promise<Response>;

/**
 * Prüft, ob eine `redirect_uri` bei Dynamic Client Registration zulässig ist.
 * Erlaubt HTTPS, lokale Loopback-URIs (CLI/Inspector) und Desktop-App-Schemas
 * (z. B. `cursor://`), blockiert aber gefährliche Schemas wie `javascript:`.
 */
export function isAllowedRedirectUri(rawUri: string): boolean {
	try {
		const parsed = new URL(rawUri);
		const protocol = parsed.protocol.toLowerCase();
		if (protocol === "https:") {
			return true;
		}
		if (protocol === "http:") {
			return (
				parsed.hostname === "localhost" ||
				parsed.hostname === "127.0.0.1" ||
				parsed.hostname === "[::1]"
			);
		}
		// Custom URI-Schemas für Desktop-Clients (z. B. cursor://, vscode://)
		if (
			/^[a-z][a-z0-9+.-]*:$/.test(protocol) &&
			protocol !== "javascript:" &&
			protocol !== "data:" &&
			protocol !== "file:"
		) {
			return true;
		}
		return false;
	} catch {
		return false;
	}
}

/**
 * Hängt OAuth-Antwortparameter sicher an die Ziel-`redirect_uri` an.
 */
function buildRedirectUrl(
	baseUri: string,
	params: Record<string, string | undefined>,
): string {
	const url = new URL(baseUri);
	for (const [key, value] of Object.entries(params)) {
		if (value !== undefined) {
			url.searchParams.set(key, value);
		}
	}
	return url.toString();
}

/**
 * Tauscht entweder einen Google Authorization Code oder ein Google Refresh Token
 * am Google OAuth Token-Endpunkt.
 */
export async function exchangeGoogleToken(
	config: ServerConfig,
	params: Record<string, string>,
	fetchImpl: FetchFn = fetch,
): Promise<GoogleTokenResponse> {
	const body = new URLSearchParams({
		client_id: config.googleClientId,
		client_secret: config.googleClientSecret,
		...params,
	});

	const response = await fetchImpl(GOOGLE_TOKEN_URL, {
		method: "POST",
		headers: {
			"Content-Type": "application/x-www-form-urlencoded",
		},
		body: body.toString(),
	});

	if (!response.ok) {
		const errorText = await response.text();
		throw new Error(
			`Google token exchange failed (${response.status}): ${errorText}`,
		);
	}

	const data = (await response.json()) as Partial<GoogleTokenResponse>;
	if (!data.access_token) {
		throw new Error("Google token response did not include access_token");
	}

	return {
		access_token: data.access_token,
		expires_in: data.expires_in ?? 3600,
		refresh_token: data.refresh_token,
		scope: data.scope,
		token_type: data.token_type,
	};
}

/**
 * Erstellt die Hono-Sub-App mit allen OAuth-2.1- und `.well-known`-Routen.
 */
export function createOAuthRoutes(
	config: ServerConfig,
	fetchImpl: FetchFn = fetch,
): Hono {
	const app = new Hono();
	const isHttps = config.mcpPublicUrl.startsWith("https://");

	/**
	 * RFC 9728 Protected Resource Metadata (sowohl Root als auch pfadspezifisch `/mcp`).
	 */
	const protectedResourceMetadata = () => ({
		resource: `${config.mcpPublicUrl}/mcp`,
		authorization_servers: [config.mcpPublicUrl],
		scopes_supported: ["wiki:read", "wiki:write"],
		bearer_methods_supported: ["header"],
	});

	app.get("/.well-known/oauth-protected-resource", (c) =>
		c.json(protectedResourceMetadata()),
	);
	app.get("/.well-known/oauth-protected-resource/mcp", (c) =>
		c.json(protectedResourceMetadata()),
	);

	/**
	 * RFC 8414 Authorization Server Metadata.
	 */
	app.get("/.well-known/oauth-authorization-server", (c) =>
		c.json({
			issuer: config.mcpPublicUrl,
			authorization_endpoint: `${config.mcpPublicUrl}/oauth/authorize`,
			token_endpoint: `${config.mcpPublicUrl}/oauth/token`,
			registration_endpoint: `${config.mcpPublicUrl}/oauth/register`,
			response_types_supported: ["code"],
			grant_types_supported: ["authorization_code", "refresh_token"],
			code_challenge_methods_supported: ["S256"],
			token_endpoint_auth_methods_supported: ["none", "client_secret_post"],
			scopes_supported: ["wiki:read", "wiki:write"],
		}),
	);

	/**
	 * RFC 7591 Dynamic Client Registration (stateless).
	 * Verpackt `redirect_uris` und `client_name` manipulationssicher in die `client_id`.
	 */
	app.post("/oauth/register", async (c) => {
		let body: Record<string, unknown>;
		try {
			body = (await c.req.json()) as Record<string, unknown>;
		} catch {
			return c.json(
				{ error: "invalid_client_metadata", error_description: "Invalid JSON" },
				400,
			);
		}

		const rawRedirectUris = body.redirect_uris;
		if (
			!Array.isArray(rawRedirectUris) ||
			rawRedirectUris.length === 0 ||
			!rawRedirectUris.every(
				(uri): uri is string =>
					typeof uri === "string" && isAllowedRedirectUri(uri),
			)
		) {
			return c.json(
				{
					error: "invalid_redirect_uri",
					error_description:
						"redirect_uris must be a non-empty array of valid HTTPS, localhost, or app scheme URLs",
				},
				400,
			);
		}

		const clientName =
			typeof body.client_name === "string" && body.client_name.trim()
				? body.client_name.trim().slice(0, 80)
				: "AI Client";

		const issuedAt = Math.floor(Date.now() / 1000);
		const clientId = await sealToken(
			{
				kind: "client",
				redirectUris: rawRedirectUris,
				clientName,
				iat: issuedAt,
			},
			config.tokenSecret,
		);

		return c.json(
			{
				client_id: clientId,
				client_name: clientName,
				client_id_issued_at: issuedAt,
				redirect_uris: rawRedirectUris,
				grant_types: ["authorization_code", "refresh_token"],
				response_types: ["code"],
				token_endpoint_auth_method: "none",
			},
			201,
		);
	});

	/**
	 * Schritt 1 des Authorization-Flows: Prüft Client + PKCE und rendert den
	 * Read-only vs. Read/Write Zwischen-Screen.
	 */
	app.get("/oauth/authorize", async (c) => {
		const responseType = c.req.query("response_type");
		const clientId = c.req.query("client_id") ?? "";
		const redirectUri = c.req.query("redirect_uri") ?? "";
		const clientState = c.req.query("state");
		const codeChallenge = c.req.query("code_challenge") ?? "";
		const codeChallengeMethod = c.req.query("code_challenge_method") ?? "";
		const resource = c.req.query("resource");

		const client = await unsealToken(clientId, "client", config.tokenSecret);
		if (!client) {
			return c.text("Invalid or unregistered client_id", 400);
		}
		if (!redirectUri || !client.redirectUris.includes(redirectUri)) {
			return c.text("Invalid redirect_uri for this client", 400);
		}

		if (responseType !== "code") {
			return c.redirect(
				buildRedirectUrl(redirectUri, {
					error: "unsupported_response_type",
					state: clientState,
				}),
			);
		}

		if (!codeChallenge || codeChallengeMethod !== "S256") {
			return c.redirect(
				buildRedirectUrl(redirectUri, {
					error: "invalid_request",
					error_description: "PKCE with S256 is required",
					state: clientState,
				}),
			);
		}

		const nonce = generateNonce();
		const now = Math.floor(Date.now() / 1000);
		const txToken = await sealToken(
			{
				kind: "consent_tx",
				nonce,
				clientId,
				clientName: client.clientName,
				redirectUri,
				clientState,
				codeChallenge,
				resource,
				exp: now + CONSENT_TTL_SECONDS,
			},
			config.tokenSecret,
		);

		setCookie(c, CONSENT_COOKIE_NAME, nonce, {
			httpOnly: true,
			secure: isHttps,
			sameSite: "Lax",
			path: "/oauth/authorize",
			maxAge: CONSENT_TTL_SECONDS,
		});

		const html = renderConsentPage({
			clientName: client.clientName,
			txToken,
			// Relativer Pfad stellt sicher, dass das Formular immer gegen exakt die
			// Origin/das Schema postet, von der/dem die Seite geladen wurde.
			actionUrl: "/oauth/authorize",
		});

		return c.html(html, 200, {
			"Cache-Control": "no-store",
			// `form-action` bewusst weggelassen: Chromium prüft `form-action` auch auf
			// 302-Redirects nach dem POST (accounts.google.com, Workspace-SSO-IdPs und
			// Client-redirect_uri bei Cancel) und würde den Login sonst blockieren.
			"Content-Security-Policy":
				"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
		});
	});

	/**
	 * Schritt 2: Verarbeitet die Auswahl auf dem Zwischen-Screen und leitet zu
	 * Google OAuth weiter (oder bricht sauber ab).
	 */
	app.post("/oauth/authorize", async (c) => {
		const form = await c.req.parseBody();
		const txToken = typeof form.tx === "string" ? form.tx : "";
		const decision = typeof form.decision === "string" ? form.decision : "";
		const rawMode = typeof form.mode === "string" ? form.mode : "read";

		const tx = await unsealToken(txToken, "consent_tx", config.tokenSecret);
		const cookieNonce = getCookie(c, CONSENT_COOKIE_NAME);
		deleteCookie(c, CONSENT_COOKIE_NAME, { path: "/oauth/authorize" });

		if (!tx || !cookieNonce || cookieNonce !== tx.nonce) {
			return c.text(
				"Authorization session expired or invalid. Please restart the connection from your AI client.",
				400,
			);
		}

		if (decision !== "approve") {
			return c.redirect(
				buildRedirectUrl(tx.redirectUri, {
					error: "access_denied",
					error_description: "User cancelled authorization",
					state: tx.clientState,
				}),
			);
		}

		const mode: AccessMode = rawMode === "write" ? "write" : "read";
		const now = Math.floor(Date.now() / 1000);
		const googleState = await sealToken(
			{
				kind: "google_state",
				clientId: tx.clientId,
				redirectUri: tx.redirectUri,
				clientState: tx.clientState,
				codeChallenge: tx.codeChallenge,
				resource: tx.resource,
				mode,
				exp: now + GOOGLE_STATE_TTL_SECONDS,
			},
			config.tokenSecret,
		);

		const googleUrl = new URL(GOOGLE_AUTH_URL);
		googleUrl.searchParams.set("client_id", config.googleClientId);
		googleUrl.searchParams.set(
			"redirect_uri",
			`${config.mcpPublicUrl}/oauth/callback`,
		);
		googleUrl.searchParams.set("response_type", "code");
		googleUrl.searchParams.set("scope", config.googleDriveScope);
		googleUrl.searchParams.set("access_type", "offline");
		googleUrl.searchParams.set("prompt", "consent");
		// Bewusst KEIN `include_granted_scopes=true`: sonst zieht Google früher
		// erteilte Projekt-Scopes (z. B. Vollzugriff `drive` aus Fulcrum Pro)
		// ungewollt ins MCP-Token und löst die "Unverified app"-Warnung aus.
		googleUrl.searchParams.set("state", googleState);

		return c.redirect(googleUrl.toString());
	});

	/**
	 * Schritt 3: Google OAuth Callback. Tauscht den Google-Code gegen Google-Tokens
	 * und stellt einen kurzlebigen MCP Authorization Code aus.
	 */
	app.get("/oauth/callback", async (c) => {
		const googleState = c.req.query("state") ?? "";
		const googleCode = c.req.query("code") ?? "";
		const googleError = c.req.query("error");

		const statePayload = await unsealToken(
			googleState,
			"google_state",
			config.tokenSecret,
		);
		if (!statePayload) {
			return c.text(
				"Invalid or expired OAuth state. Please restart the connection from your AI client.",
				400,
			);
		}

		if (googleError || !googleCode) {
			return c.redirect(
				buildRedirectUrl(statePayload.redirectUri, {
					error: "access_denied",
					error_description: googleError ?? "Missing Google authorization code",
					state: statePayload.clientState,
				}),
			);
		}

		try {
			const googleTokens = await exchangeGoogleToken(
				config,
				{
					grant_type: "authorization_code",
					code: googleCode,
					redirect_uri: `${config.mcpPublicUrl}/oauth/callback`,
				},
				fetchImpl,
			);

			const now = Math.floor(Date.now() / 1000);
			const mcpCode = await sealToken(
				{
					kind: "auth_code",
					clientId: statePayload.clientId,
					redirectUri: statePayload.redirectUri,
					codeChallenge: statePayload.codeChallenge,
					resource: statePayload.resource,
					mode: statePayload.mode,
					googleAccessToken: googleTokens.access_token,
					googleRefreshToken: googleTokens.refresh_token,
					googleExpiresAt: now + googleTokens.expires_in,
					exp: now + AUTH_CODE_TTL_SECONDS,
				},
				config.tokenSecret,
			);

			return c.redirect(
				buildRedirectUrl(statePayload.redirectUri, {
					code: mcpCode,
					state: statePayload.clientState,
				}),
			);
		} catch (error) {
			const message =
				error instanceof Error ? error.message : "Google token exchange failed";
			return c.redirect(
				buildRedirectUrl(statePayload.redirectUri, {
					error: "server_error",
					error_description: message.slice(0, 200),
					state: statePayload.clientState,
				}),
			);
		}
	});

	/**
	 * Schritt 4: OAuth Token-Endpunkt (`authorization_code` + `refresh_token`).
	 */
	app.post("/oauth/token", async (c) => {
		const contentType = c.req.header("content-type") ?? "";
		let params: Record<string, string> = {};

		if (contentType.includes("application/json")) {
			const json = (await c.req.json().catch(() => ({}))) as Record<
				string,
				unknown
			>;
			for (const [k, v] of Object.entries(json)) {
				if (typeof v === "string") params[k] = v;
			}
		} else {
			const form = await c.req.parseBody();
			for (const [k, v] of Object.entries(form)) {
				if (typeof v === "string") params[k] = v;
			}
		}

		const grantType = params.grant_type;
		const now = Math.floor(Date.now() / 1000);

		if (grantType === "authorization_code") {
			const code = params.code ?? "";
			const redirectUri = params.redirect_uri ?? "";
			const codeVerifier = params.code_verifier ?? "";
			const clientId = params.client_id;

			const authCode = await unsealToken(code, "auth_code", config.tokenSecret);
			if (!authCode) {
				return c.json(
					{
						error: "invalid_grant",
						error_description: "Invalid or expired authorization code",
					},
					400,
				);
			}

			if (clientId && clientId !== authCode.clientId) {
				return c.json(
					{ error: "invalid_grant", error_description: "client_id mismatch" },
					400,
				);
			}

			if (redirectUri && redirectUri !== authCode.redirectUri) {
				return c.json(
					{
						error: "invalid_grant",
						error_description: "redirect_uri mismatch",
					},
					400,
				);
			}

			const pkceValid = await verifyPkceS256(
				codeVerifier,
				authCode.codeChallenge,
			);
			if (!pkceValid) {
				return c.json(
					{
						error: "invalid_grant",
						error_description: "PKCE code_verifier verification failed",
					},
					400,
				);
			}

			const accessToken = await sealToken(
				{
					kind: "access_token",
					clientId: authCode.clientId,
					mode: authCode.mode,
					googleAccessToken: authCode.googleAccessToken,
					googleRefreshToken: authCode.googleRefreshToken,
					googleExpiresAt: authCode.googleExpiresAt,
					exp: now + ACCESS_TOKEN_TTL_SECONDS,
				},
				config.tokenSecret,
			);

			const responseBody: Record<string, unknown> = {
				access_token: accessToken,
				token_type: "Bearer",
				expires_in: ACCESS_TOKEN_TTL_SECONDS,
				scope: authCode.mode === "write" ? "wiki:read wiki:write" : "wiki:read",
			};

			if (authCode.googleRefreshToken) {
				responseBody.refresh_token = await sealToken(
					{
						kind: "refresh_token",
						clientId: authCode.clientId,
						mode: authCode.mode,
						googleRefreshToken: authCode.googleRefreshToken,
						exp: now + REFRESH_TOKEN_TTL_SECONDS,
					},
					config.tokenSecret,
				);
			}

			return c.json(responseBody, 200, { "Cache-Control": "no-store" });
		}

		if (grantType === "refresh_token") {
			const refreshToken = params.refresh_token ?? "";
			const payload = await unsealToken(
				refreshToken,
				"refresh_token",
				config.tokenSecret,
			);

			if (!payload) {
				return c.json(
					{
						error: "invalid_grant",
						error_description: "Invalid or expired refresh_token",
					},
					400,
				);
			}

			try {
				const googleTokens = await exchangeGoogleToken(
					config,
					{
						grant_type: "refresh_token",
						refresh_token: payload.googleRefreshToken,
					},
					fetchImpl,
				);

				const nextRefresh =
					googleTokens.refresh_token ?? payload.googleRefreshToken;

				const accessToken = await sealToken(
					{
						kind: "access_token",
						clientId: payload.clientId,
						mode: payload.mode,
						googleAccessToken: googleTokens.access_token,
						googleRefreshToken: nextRefresh,
						googleExpiresAt: now + googleTokens.expires_in,
						exp: now + ACCESS_TOKEN_TTL_SECONDS,
					},
					config.tokenSecret,
				);

				const nextMcpRefreshToken = await sealToken(
					{
						kind: "refresh_token",
						clientId: payload.clientId,
						mode: payload.mode,
						googleRefreshToken: nextRefresh,
						exp: now + REFRESH_TOKEN_TTL_SECONDS,
					},
					config.tokenSecret,
				);

				return c.json(
					{
						access_token: accessToken,
						refresh_token: nextMcpRefreshToken,
						token_type: "Bearer",
						expires_in: ACCESS_TOKEN_TTL_SECONDS,
						scope:
							payload.mode === "write" ? "wiki:read wiki:write" : "wiki:read",
					},
					200,
					{ "Cache-Control": "no-store" },
				);
			} catch (error) {
				return c.json(
					{
						error: "invalid_grant",
						error_description:
							error instanceof Error
								? error.message
								: "Failed to refresh Google access token",
					},
					400,
				);
			}
		}

		return c.json(
			{
				error: "unsupported_grant_type",
				error_description:
					"Supported grant_types are authorization_code and refresh_token",
			},
			400,
		);
	});

	return app;
}
