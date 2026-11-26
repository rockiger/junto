import { describe, expect, test } from "bun:test";
import { createApp } from "../app";
import type { ServerConfig } from "../config";
import { computePkceS256, sealToken } from "../crypto/tokens";
import type { DriveClient } from "../drive/client";
import type { FetchFn } from "./routes";

const TEST_CONFIG: ServerConfig = {
	port: 3000,
	mcpPublicUrl: "https://mcp.fulcrum.wiki",
	fulcrumAppUrl: "https://fulcrum.wiki",
	googleClientId: "google-client-id",
	googleClientSecret: "google-client-secret",
	tokenSecret: "test-secret-that-is-definitely-longer-than-32-chars",
	googleDriveScope: "https://www.googleapis.com/auth/drive.file",
};

const EMPTY_DRIVE_CLIENT: DriveClient = {
	listFiles: async () => [],
	getFileMetadata: async () => {
		throw new Error("not implemented");
	},
	getFileContent: async () => "",
	createMarkdownFile: async () => {
		throw new Error("not implemented");
	},
	updateFileContent: async () => {
		throw new Error("not implemented");
	},
	updateFileMetadata: async () => {
		throw new Error("not implemented");
	},
	createFolder: async () => {
		throw new Error("not implemented");
	},
	moveFile: async () => {
		throw new Error("not implemented");
	},
};

/**
 * Hilfsfunktion: Sendet einen `tools/list`-MCP-Request mit Bearer-Token.
 */
async function listMcpTools(app: ReturnType<typeof createApp>, token: string) {
	const response = await app.request("https://mcp.fulcrum.wiki/mcp", {
		method: "POST",
		headers: {
			Authorization: `Bearer ${token}`,
			"Content-Type": "application/json",
			Accept: "application/json, text/event-stream",
		},
		body: JSON.stringify({
			jsonrpc: "2.0",
			id: 1,
			method: "tools/list",
			params: {},
		}),
	});
	expect(response.status).toBe(200);
	const json = (await response.json()) as {
		result: { tools: { name: string }[] };
	};
	return json.result.tools.map((t) => t.name);
}

describe("OAuth 2.1 flow & MCP endpoint authorization", () => {
	test("serves RFC 9728 and RFC 8414 metadata documents", async () => {
		const app = createApp(TEST_CONFIG);

		const prm = await app.request(
			"https://mcp.fulcrum.wiki/.well-known/oauth-protected-resource/mcp",
		);
		expect(prm.status).toBe(200);
		const prmJson = (await prm.json()) as {
			resource: string;
			authorization_servers: string[];
		};
		expect(prmJson.resource).toBe("https://mcp.fulcrum.wiki/mcp");
		expect(prmJson.authorization_servers).toEqual(["https://mcp.fulcrum.wiki"]);

		const asm = await app.request(
			"https://mcp.fulcrum.wiki/.well-known/oauth-authorization-server",
		);
		expect(asm.status).toBe(200);
		const asmJson = (await asm.json()) as {
			authorization_endpoint: string;
			token_endpoint: string;
			registration_endpoint: string;
		};
		expect(asmJson.authorization_endpoint).toBe(
			"https://mcp.fulcrum.wiki/oauth/authorize",
		);
		expect(asmJson.token_endpoint).toBe("https://mcp.fulcrum.wiki/oauth/token");
		expect(asmJson.registration_endpoint).toBe(
			"https://mcp.fulcrum.wiki/oauth/register",
		);
	});

	test("executes full DCR -> Consent -> Google Callback -> PKCE Token exchange", async () => {
		const mockFetch: FetchFn = async (input) => {
			const url = typeof input === "string" ? input : input.toString();
			if (url === "https://oauth2.googleapis.com/token") {
				return new Response(
					JSON.stringify({
						access_token: "ya29.google-access",
						refresh_token: "1//google-refresh",
						expires_in: 3600,
						token_type: "Bearer",
					}),
					{ status: 200, headers: { "Content-Type": "application/json" } },
				);
			}
			throw new Error(`Unexpected fetch URL: ${url}`);
		};

		const app = createApp(TEST_CONFIG, {
			fetchImpl: mockFetch,
			driveClientFactory: () => EMPTY_DRIVE_CLIENT,
		});

		// 1. Dynamic Client Registration
		const regRes = await app.request("https://mcp.fulcrum.wiki/oauth/register", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({
				client_name: "Claude",
				redirect_uris: ["https://claude.ai/api/mcp/auth_callback"],
			}),
		});
		expect(regRes.status).toBe(201);
		const reg = (await regRes.json()) as { client_id: string };
		expect(reg.client_id.startsWith("fc_")).toBe(true);

		// 2. GET /oauth/authorize -> rendert Read/Write-Zwischen-Screen + CSRF-Cookie
		const verifier = "v".repeat(64);
		const challenge = await computePkceS256(verifier);
		const authUrl = new URL("https://mcp.fulcrum.wiki/oauth/authorize");
		authUrl.searchParams.set("response_type", "code");
		authUrl.searchParams.set("client_id", reg.client_id);
		authUrl.searchParams.set(
			"redirect_uri",
			"https://claude.ai/api/mcp/auth_callback",
		);
		authUrl.searchParams.set("state", "client-state-123");
		authUrl.searchParams.set("code_challenge", challenge);
		authUrl.searchParams.set("code_challenge_method", "S256");

		const consentRes = await app.request(authUrl.toString());
		expect(consentRes.status).toBe(200);
		const csp = consentRes.headers.get("content-security-policy") ?? "";
		expect(csp).toContain("default-src 'none'");
		expect(csp).not.toContain("form-action");
		const html = await consentRes.text();
		expect(html).toContain('action="/oauth/authorize"');
		expect(html).toContain("Read only");
		expect(html).toContain("Read &amp; Write");

		const txMatch = html.match(/name="tx" value="([^"]+)"/);
		expect(txMatch).not.toBeNull();
		const setCookieHeader = consentRes.headers.get("set-cookie") ?? "";
		const cookiePair = setCookieHeader.split(";")[0];

		// 3. POST /oauth/authorize (Nutzer wählt Read & Write) -> Redirect zu Google
		const approveBody = new URLSearchParams({
			tx: txMatch![1],
			mode: "write",
			decision: "approve",
		});
		const googleRedirectRes = await app.request(
			"https://mcp.fulcrum.wiki/oauth/authorize",
			{
				method: "POST",
				headers: {
					"Content-Type": "application/x-www-form-urlencoded",
					Cookie: cookiePair,
				},
				body: approveBody.toString(),
			},
		);
		expect(googleRedirectRes.status).toBe(302);
		const googleLocation = new URL(
			googleRedirectRes.headers.get("location") ?? "",
		);
		expect(googleLocation.origin).toBe("https://accounts.google.com");
		expect(googleLocation.searchParams.get("access_type")).toBe("offline");
		expect(googleLocation.searchParams.get("scope")).toBe(
			"https://www.googleapis.com/auth/drive.file",
		);
		expect(googleLocation.searchParams.get("include_granted_scopes")).toBeNull();
		const googleState = googleLocation.searchParams.get("state")!;

		// 4. GET /oauth/callback -> Redirect zurück an Claude mit MCP-Code
		const callbackRes = await app.request(
			`https://mcp.fulcrum.wiki/oauth/callback?code=google-auth-code&state=${encodeURIComponent(googleState)}`,
		);
		expect(callbackRes.status).toBe(302);
		const clientCallback = new URL(callbackRes.headers.get("location") ?? "");
		expect(clientCallback.origin).toBe("https://claude.ai");
		expect(clientCallback.searchParams.get("state")).toBe("client-state-123");
		const mcpCode = clientCallback.searchParams.get("code")!;

		// 5. POST /oauth/token -> tauscht Code + PKCE gegen Access- & Refresh-Token
		const tokenRes = await app.request("https://mcp.fulcrum.wiki/oauth/token", {
			method: "POST",
			headers: { "Content-Type": "application/x-www-form-urlencoded" },
			body: new URLSearchParams({
				grant_type: "authorization_code",
				code: mcpCode,
				client_id: reg.client_id,
				redirect_uri: "https://claude.ai/api/mcp/auth_callback",
				code_verifier: verifier,
			}).toString(),
		});
		expect(tokenRes.status).toBe(200);
		const tokens = (await tokenRes.json()) as {
			access_token: string;
			refresh_token: string;
			scope: string;
		};
		expect(tokens.access_token.startsWith("fat_")).toBe(true);
		expect(tokens.refresh_token.startsWith("frt_")).toBe(true);
		expect(tokens.scope).toBe("wiki:read wiki:write");
	});

	test("returns 401 with WWW-Authenticate without token and filters tools by mode", async () => {
		const app = createApp(TEST_CONFIG, {
			driveClientFactory: () => EMPTY_DRIVE_CLIENT,
		});

		const unauth = await app.request("https://mcp.fulcrum.wiki/mcp", {
			method: "POST",
			body: "{}",
		});
		expect(unauth.status).toBe(401);
		expect(unauth.headers.get("www-authenticate")).toContain(
			"oauth-protected-resource/mcp",
		);

		const now = Math.floor(Date.now() / 1000);
		const readToken = await sealToken(
			{
				kind: "access_token",
				clientId: "fc_test",
				mode: "read",
				googleAccessToken: "ya29.read",
				googleExpiresAt: now + 3600,
				exp: now + 3600,
			},
			TEST_CONFIG.tokenSecret,
		);
		const writeToken = await sealToken(
			{
				kind: "access_token",
				clientId: "fc_test",
				mode: "write",
				googleAccessToken: "ya29.write",
				googleExpiresAt: now + 3600,
				exp: now + 3600,
			},
			TEST_CONFIG.tokenSecret,
		);

		const readTools = await listMcpTools(app, readToken);
		expect(readTools.sort()).toEqual([
			"get_wiki_tree",
			"list_spaces",
			"read_page",
			"search_pages",
		]);

		const writeTools = await listMcpTools(app, writeToken);
		expect(writeTools.sort()).toEqual([
			"archive_page",
			"create_page",
			"get_wiki_tree",
			"list_spaces",
			"move_page",
			"read_page",
			"search_pages",
			"update_page",
		]);
	});
});
