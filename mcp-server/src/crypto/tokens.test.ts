import { describe, expect, test } from "bun:test";
import {
	computePkceS256,
	sealToken,
	unsealToken,
	verifyPkceS256,
} from "./tokens";

const TEST_SECRET = "super-secret-key-for-unit-tests-at-least-32-chars";

describe("stateless AES-256-GCM tokens", () => {
	test("seals and unseals access_token payload roundtrip", async () => {
		const now = Math.floor(Date.now() / 1000);
		const token = await sealToken(
			{
				kind: "access_token",
				clientId: "fc_test",
				mode: "write",
				googleAccessToken: "ya29.abc",
				googleRefreshToken: "1//refresh",
				googleExpiresAt: now + 3600,
				exp: now + 3600,
			},
			TEST_SECRET,
		);

		expect(token.startsWith("fat_")).toBe(true);
		const decoded = await unsealToken(token, "access_token", TEST_SECRET, now);
		expect(decoded).not.toBeNull();
		expect(decoded?.mode).toBe("write");
		expect(decoded?.googleAccessToken).toBe("ya29.abc");
		expect(decoded?.googleRefreshToken).toBe("1//refresh");
	});

	test("rejects expired tokens", async () => {
		const now = 1_700_000_000;
		const token = await sealToken(
			{
				kind: "auth_code",
				clientId: "fc_1",
				redirectUri: "https://claude.ai/api/mcp/auth_callback",
				codeChallenge: "challenge",
				mode: "read",
				googleAccessToken: "ya29.abc",
				googleExpiresAt: now + 3600,
				exp: now + 60,
			},
			TEST_SECRET,
		);

		const decoded = await unsealToken(token, "auth_code", TEST_SECRET, now + 61);
		expect(decoded).toBeNull();
	});

	test("rejects tampered tokens and cross-kind token reuse", async () => {
		const now = Math.floor(Date.now() / 1000);
		const token = await sealToken(
			{
				kind: "google_state",
				clientId: "fc_1",
				redirectUri: "https://example.com/cb",
				codeChallenge: "abc",
				mode: "read",
				exp: now + 600,
			},
			TEST_SECRET,
		);

		// Manipuliertes letztes Zeichen
		const tampered = `${token.slice(0, -1)}${token.endsWith("A") ? "B" : "A"}`;
		expect(await unsealToken(tampered, "google_state", TEST_SECRET)).toBeNull();

		// Falsches Secret
		expect(
			await unsealToken(
				token,
				"google_state",
				"different-secret-that-is-also-longer-than-32-chars",
			),
		).toBeNull();

		// Präfix-Fälschung (AAD-Prüfung verhindert Cross-Kind-Nutzung)
		const forgedPrefix = `fat_${token.slice(4)}`;
		expect(
			await unsealToken(forgedPrefix, "access_token", TEST_SECRET),
		).toBeNull();
	});

	test("verifies PKCE S256 code_verifier accurately", async () => {
		const verifier = "a".repeat(64);
		const challenge = await computePkceS256(verifier);

		expect(await verifyPkceS256(verifier, challenge)).toBe(true);
		expect(await verifyPkceS256("b".repeat(64), challenge)).toBe(false);
		expect(await verifyPkceS256("too-short", challenge)).toBe(false);
	});
});
