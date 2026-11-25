/**
 * Stateless AES-256-GCM Token-Versiegelung und PKCE-Prüfung.
 *
 * WAS: Verschlüsselt und verifiziert selbst-enthaltene OAuth-Artefakte
 *      (`client_id`, Consent-Transaktion, Google-State, Auth-Code, Access- und
 *      Refresh-Token) sowie PKCE-S256-Challenges.
 * WARUM: Der MCP-Server soll ohne Datenbank auf Coolify laufen und niemals
 *        Google-Tokens auf der Festplatte ablegen. Gleichzeitig dürfen Clients
 *        Payloads wie `redirect_uris`, `mode` (read/write) oder Google-Tokens
 *        weder lesen noch manipulieren können.
 * WIE: Leitet aus `MCP_TOKEN_SECRET` via SHA-256 einen 256-Bit-AES-GCM-Schlüssel
 *      ab, erzeugt pro Token eine zufällige 96-Bit-IV und bindet den Token-Typ
 *      (`kind`) als Additional Authenticated Data (AAD), damit z. B. ein
 *      `state`-Token niemals als `access_token` zweckentfremdet werden kann.
 */

export type AccessMode = "read" | "write";

export interface RegisteredClientPayload {
	kind: "client";
	redirectUris: string[];
	clientName: string;
	iat: number;
}

export interface ConsentTxPayload {
	kind: "consent_tx";
	nonce: string;
	clientId: string;
	clientName: string;
	redirectUri: string;
	clientState?: string;
	codeChallenge: string;
	resource?: string;
	exp: number;
}

export interface GoogleOAuthStatePayload {
	kind: "google_state";
	clientId: string;
	redirectUri: string;
	clientState?: string;
	codeChallenge: string;
	resource?: string;
	mode: AccessMode;
	exp: number;
}

export interface AuthCodePayload {
	kind: "auth_code";
	clientId: string;
	redirectUri: string;
	codeChallenge: string;
	resource?: string;
	mode: AccessMode;
	googleAccessToken: string;
	googleRefreshToken?: string;
	googleExpiresAt: number;
	exp: number;
}

export interface AccessTokenPayload {
	kind: "access_token";
	clientId: string;
	mode: AccessMode;
	googleAccessToken: string;
	googleRefreshToken?: string;
	googleExpiresAt: number;
	exp: number;
}

export interface RefreshTokenPayload {
	kind: "refresh_token";
	clientId: string;
	mode: AccessMode;
	googleRefreshToken: string;
	exp: number;
}

export type SealedPayload =
	| RegisteredClientPayload
	| ConsentTxPayload
	| GoogleOAuthStatePayload
	| AuthCodePayload
	| AccessTokenPayload
	| RefreshTokenPayload;

const PREFIX_BY_KIND: Record<SealedPayload["kind"], string> = {
	client: "fc_",
	consent_tx: "ftx_",
	google_state: "fst_",
	auth_code: "fcode_",
	access_token: "fat_",
	refresh_token: "frt_",
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * Kodiert Bytes URL-sicher als Base64url ohne Padding.
 */
function toBase64Url(bytes: Uint8Array): string {
	let binary = "";
	for (const byte of bytes) {
		binary += String.fromCharCode(byte);
	}
	return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Dekodiert einen Base64url-String zurück in Bytes.
 */
function fromBase64Url(input: string): Uint8Array<ArrayBuffer> {
	const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
	const padding = (4 - (normalized.length % 4)) % 4;
	const padded = normalized + "=".repeat(padding);
	const binary = atob(padded);
	const bytes = new Uint8Array(new ArrayBuffer(binary.length));
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes;
}

/**
 * Leitet deterministisch einen 256-Bit-AES-GCM-CryptoKey aus dem Klartext-Secret ab.
 */
async function deriveAesKey(secret: string): Promise<CryptoKey> {
	const hash = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
	return crypto.subtle.importKey("raw", hash, { name: "AES-GCM" }, false, [
		"encrypt",
		"decrypt",
	]);
}

/**
 * Verschlüsselt und authentifiziert ein typisiertes Token-Payload.
 *
 * Das Ergebnis hat die Form `<prefix><base64url(iv || ciphertext+tag)>`.
 */
export async function sealToken<T extends SealedPayload>(
	payload: T,
	secret: string,
): Promise<string> {
	const key = await deriveAesKey(secret);
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const aad = encoder.encode(payload.kind);
	const plaintext = encoder.encode(JSON.stringify(payload));

	const ciphertext = new Uint8Array(
		await crypto.subtle.encrypt(
			{ name: "AES-GCM", iv, additionalData: aad },
			key,
			plaintext,
		),
	);

	const combined = new Uint8Array(iv.length + ciphertext.length);
	combined.set(iv, 0);
	combined.set(ciphertext, iv.length);

	return `${PREFIX_BY_KIND[payload.kind]}${toBase64Url(combined)}`;
}

/**
 * Entschlüsselt und prüft ein versiegeltes Token inklusive Typ-Präfix, AAD und `exp`.
 * Gibt bei ungültigen, manipulierten oder abgelaufenen Tokens `null` zurück.
 */
export async function unsealToken<K extends SealedPayload["kind"]>(
	token: string,
	expectedKind: K,
	secret: string,
	nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<Extract<SealedPayload, { kind: K }> | null> {
	const prefix = PREFIX_BY_KIND[expectedKind];
	if (!token || !token.startsWith(prefix)) {
		return null;
	}

	try {
		const raw = fromBase64Url(token.slice(prefix.length));
		// Mindestens 12 Bytes IV + 16 Bytes GCM Auth-Tag
		if (raw.length < 28) {
			return null;
		}

		const iv = raw.subarray(0, 12);
		const ciphertext = raw.subarray(12);
		const key = await deriveAesKey(secret);
		const aad = encoder.encode(expectedKind);

		const decrypted = await crypto.subtle.decrypt(
			{ name: "AES-GCM", iv, additionalData: aad },
			key,
			ciphertext,
		);

		const parsed = JSON.parse(decoder.decode(decrypted)) as SealedPayload;
		if (parsed.kind !== expectedKind) {
			return null;
		}
		if ("exp" in parsed && parsed.exp <= nowSeconds) {
			return null;
		}

		return parsed as Extract<SealedPayload, { kind: K }>;
	} catch {
		return null;
	}
}

/**
 * Erzeugt einen zufälligen URL-sicheren Nonce-String (z. B. für CSRF-Cookies).
 */
export function generateNonce(byteLength = 24): string {
	return toBase64Url(crypto.getRandomValues(new Uint8Array(byteLength)));
}

/**
 * Berechnet die PKCE S256 Code Challenge aus einem `code_verifier`.
 */
export async function computePkceS256(verifier: string): Promise<string> {
	const digest = await crypto.subtle.digest("SHA-256", encoder.encode(verifier));
	return toBase64Url(new Uint8Array(digest));
}

/**
 * Vergleicht zwei Strings in konstanter Zeit, um Timing-Seitenkanäle zu vermeiden.
 */
function timingSafeEqual(a: string, b: string): boolean {
	if (a.length !== b.length) {
		return false;
	}
	let diff = 0;
	for (let i = 0; i < a.length; i++) {
		diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	}
	return diff === 0;
}

/**
 * Prüft einen PKCE `code_verifier` gegen die gespeicherte S256-Challenge.
 */
export async function verifyPkceS256(
	verifier: string,
	expectedChallenge: string,
): Promise<boolean> {
	// RFC 7636: verifier muss 43..128 Zeichen lang sein
	if (verifier.length < 43 || verifier.length > 128) {
		return false;
	}
	const actualChallenge = await computePkceS256(verifier);
	return timingSafeEqual(actualChallenge, expectedChallenge);
}
