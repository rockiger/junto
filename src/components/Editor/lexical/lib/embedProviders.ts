/**
 * URL-Parser und Provider-Registry für eingebettete Web-Inhalte.
 *
 * Was: Erkennt unterstützte URLs von YouTube, X.com (Twitter), Instagram, Vimeo,
 * Figma, Loom und CodePen und übersetzt sie in sichere Embed-Metadaten.
 * Warum: Externe Websites benötigen je nach Plattform unterschiedliche Embed-URLs
 * oder Widgets (z. B. `youtube-nocookie.com` für YouTube, `widgets.js` für X.com).
 * Eine zentrale, reine Parser-Schicht hält URL-Validierung, Link-Konvertierung,
 * Modal-Vorschau und Rendering konsistent und einfach testbar.
 * Wie: Parst ausschließlich `http:`/`https:`-URLs über die Standard-`URL`-API und
 * validiert extrahierte IDs gegen strikte Whitelist-RegExes.
 */

export type EmbedProviderId =
	| "youtube"
	| "x"
	| "instagram"
	| "vimeo"
	| "figma"
	| "loom"
	| "codepen";

export interface ParsedEmbed {
	/** CSS-Seitenverhältnis für responsive Video-/Media-Container (z. B. `"16 / 9"`). */
	aspectRatio?: string;
	/** Sichere Embed-URL für `<iframe>`-Anbieter (bei X.com ungesetzt, da `widgets.js`). */
	embedUrl?: string;
	/** Feste Mindesthöhe in Pixeln für interaktive Embeds (z. B. Figma, CodePen, Instagram). */
	height?: number;
	/** Extrahierte eindeutige Medien-/Post-ID. */
	id: string;
	/** Optionale Maximalbreite in Pixeln (z. B. für Hochformat-Shorts, Instagram oder X). */
	maxWidth?: number;
	/** Ursprünglich gespeicherte URL (für Fallback-Links und Markdown-Roundtrip). */
	originalUrl: string;
	/** Technischer Anbieter-Schlüssel. */
	provider: EmbedProviderId;
	/** Menschenlesbarer Anbieter-Name für Badges und Barrierefreiheit. */
	providerLabel: string;
}

/** Übersicht der unterstützten Anbieter für UI-Hinweise (z. B. im Embed-Modal). */
export const SUPPORTED_EMBED_PROVIDERS = [
	"YouTube",
	"X.com",
	"Instagram",
	"Vimeo",
	"Figma",
	"Loom",
	"CodePen",
] as const;

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const TWEET_ID_RE = /^\d{1,25}$/;
const VIMEO_ID_RE = /^\d{4,25}$/;
const INSTAGRAM_CODE_RE = /^[A-Za-z0-9_-]{5,40}$/;
const LOOM_ID_RE = /^[a-f0-9]{16,40}$/i;
const CODEPEN_USER_RE = /^[A-Za-z0-9_.-]{1,60}$/;
const CODEPEN_PEN_RE = /^[A-Za-z0-9_-]{3,20}$/;

/**
 * Parst YouTube-Zeitstempel-Parameter (`t=1m30s`, `t=90`, `start=45`) in Sekunden.
 *
 * Was: Wandelt gängige YouTube-Startzeitformate in eine positive Ganzzahl (Sekunden) um.
 * Warum: Eingefügte YouTube-Links mit Zeitstempel sollen im Embed an derselben Stelle starten.
 */
function parseYouTubeStartSeconds(raw: string | null): number | null {
	if (!raw) return null;
	if (/^\d+$/.test(raw)) {
		const seconds = Number.parseInt(raw, 10);
		return seconds > 0 ? seconds : null;
	}
	const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(raw.trim());
	if (!match) return null;
	const hours = match[1] ? Number.parseInt(match[1], 10) : 0;
	const minutes = match[2] ? Number.parseInt(match[2], 10) : 0;
	const seconds = match[3] ? Number.parseInt(match[3], 10) : 0;
	const total = hours * 3600 + minutes * 60 + seconds;
	return total > 0 ? total : null;
}

/**
 * Entfernt ein führendes `www.` / `m.` / `mobile.` vom Hostnamen für robustes Matching.
 */
function normalizeHost(hostname: string): string {
	return hostname.toLowerCase().replace(/^(?:www\.|m\.|mobile\.)/, "");
}

/**
 * Erkennt und parst YouTube-URLs (`watch`, `youtu.be`, `shorts`, `embed`, `live`).
 */
function parseYouTube(url: URL, originalUrl: string): ParsedEmbed | null {
	const host = normalizeHost(url.hostname);
	const segments = url.pathname.split("/").filter(Boolean);
	let id: string | null = null;
	let isShort = false;

	if (host === "youtu.be") {
		id = segments[0] ?? null;
	} else if (host === "youtube.com" || host === "youtube-nocookie.com") {
		if (segments[0] === "watch") {
			id = url.searchParams.get("v");
		} else if (
			segments[0] === "embed" ||
			segments[0] === "live" ||
			segments[0] === "shorts"
		) {
			id = segments[1] ?? null;
			isShort = segments[0] === "shorts";
		}
	}

	if (!id || !YOUTUBE_ID_RE.test(id)) return null;

	const start = parseYouTubeStartSeconds(
		url.searchParams.get("t") ?? url.searchParams.get("start"),
	);
	const query = start ? `?start=${start}` : "";

	return {
		aspectRatio: isShort ? "9 / 16" : "16 / 9",
		embedUrl: `https://www.youtube-nocookie.com/embed/${id}${query}`,
		id,
		maxWidth: isShort ? 360 : undefined,
		originalUrl,
		provider: "youtube",
		providerLabel: isShort ? "YouTube Shorts" : "YouTube",
	};
}

/**
 * Erkennt X.com- und Twitter-Status-URLs (`x.com/{user}/status/{id}`).
 */
function parseX(url: URL, originalUrl: string): ParsedEmbed | null {
	const host = normalizeHost(url.hostname);
	if (host !== "x.com" && host !== "twitter.com") return null;

	const segments = url.pathname.split("/").filter(Boolean);
	// Unterstützt `/{user}/status/{id}` sowie `/i/web/status/{id}` oder `/i/status/{id}`.
	const statusIndex = segments.findIndex(
		(segment) => segment.toLowerCase() === "status",
	);
	const id = statusIndex !== -1 ? segments[statusIndex + 1] : null;
	if (!id || !TWEET_ID_RE.test(id)) return null;

	return {
		id,
		maxWidth: 550,
		originalUrl,
		provider: "x",
		providerLabel: "X",
	};
}

/**
 * Erkennt Instagram-Beiträge, Reels und IGTV-Links (`instagram.com/p|reel|tv/{code}`).
 */
function parseInstagram(url: URL, originalUrl: string): ParsedEmbed | null {
	const host = normalizeHost(url.hostname);
	if (host !== "instagram.com") return null;

	const segments = url.pathname.split("/").filter(Boolean);
	const kindIndex = segments.findIndex((segment) =>
		["p", "reel", "reels", "tv"].includes(segment.toLowerCase()),
	);
	if (kindIndex === -1) return null;

	const rawKind = segments[kindIndex].toLowerCase();
	const kind = rawKind === "reels" ? "reel" : rawKind;
	const code = segments[kindIndex + 1];
	if (!code || !INSTAGRAM_CODE_RE.test(code)) return null;

	return {
		embedUrl: `https://www.instagram.com/${kind}/${code}/embed/captioned/`,
		height: kind === "reel" ? 640 : 540,
		id: code,
		maxWidth: 540,
		originalUrl,
		provider: "instagram",
		providerLabel: "Instagram",
	};
}

/**
 * Erkennt Vimeo-Video-URLs (`vimeo.com/{id}`, `player.vimeo.com/video/{id}`).
 */
function parseVimeo(url: URL, originalUrl: string): ParsedEmbed | null {
	const host = normalizeHost(url.hostname);
	const segments = url.pathname.split("/").filter(Boolean);
	let id: string | null = null;

	if (host === "player.vimeo.com" && segments[0] === "video") {
		id = segments[1] ?? null;
	} else if (host === "vimeo.com") {
		// Letztes rein numerisches Pfadsegment (unterstützt auch Channels/Groups).
		const numeric = [...segments].reverse().find((s) => VIMEO_ID_RE.test(s));
		id = numeric ?? null;
	}

	if (!id || !VIMEO_ID_RE.test(id)) return null;

	return {
		aspectRatio: "16 / 9",
		embedUrl: `https://player.vimeo.com/video/${id}?dnt=1`,
		id,
		originalUrl,
		provider: "vimeo",
		providerLabel: "Vimeo",
	};
}

/**
 * Erkennt Figma-Dateien, Designs, Prototypen, FigJam-Boards und Slides.
 */
function parseFigma(url: URL, originalUrl: string): ParsedEmbed | null {
	const host = normalizeHost(url.hostname);
	if (host !== "figma.com") return null;

	const segments = url.pathname.split("/").filter(Boolean);
	const validRoots = new Set(["file", "design", "proto", "board", "slides"]);
	if (!segments[0] || !validRoots.has(segments[0].toLowerCase()) || !segments[1]) {
		return null;
	}

	return {
		embedUrl: `https://www.figma.com/embed?embed_host=fulcrum&url=${encodeURIComponent(originalUrl)}`,
		height: 450,
		id: segments[1],
		originalUrl,
		provider: "figma",
		providerLabel: "Figma",
	};
}

/**
 * Erkennt Loom-Video-Links (`loom.com/share/{id}`, `loom.com/embed/{id}`).
 */
function parseLoom(url: URL, originalUrl: string): ParsedEmbed | null {
	const host = normalizeHost(url.hostname);
	if (host !== "loom.com") return null;

	const segments = url.pathname.split("/").filter(Boolean);
	if (
		(segments[0] !== "share" && segments[0] !== "embed") ||
		!segments[1] ||
		!LOOM_ID_RE.test(segments[1])
	) {
		return null;
	}

	return {
		aspectRatio: "16 / 9",
		embedUrl: `https://www.loom.com/embed/${segments[1]}`,
		id: segments[1],
		originalUrl,
		provider: "loom",
		providerLabel: "Loom",
	};
}

/**
 * Erkennt CodePen-Links (`codepen.io/{user}/pen/{id}`).
 */
function parseCodePen(url: URL, originalUrl: string): ParsedEmbed | null {
	const host = normalizeHost(url.hostname);
	if (host !== "codepen.io") return null;

	const segments = url.pathname.split("/").filter(Boolean);
	if (
		segments.length < 3 ||
		(segments[1] !== "pen" && segments[1] !== "embed") ||
		!CODEPEN_USER_RE.test(segments[0]) ||
		!CODEPEN_PEN_RE.test(segments[2])
	) {
		return null;
	}

	return {
		embedUrl: `https://codepen.io/${segments[0]}/embed/${segments[2]}?default-tab=result`,
		height: 420,
		id: `${segments[0]}/${segments[2]}`,
		originalUrl,
		provider: "codepen",
		providerLabel: "CodePen",
	};
}

/**
 * Normalisiert eine Nutzereingabe zu einer gültigen `http(s)`-URL (ergänzt fehlendes `https://`).
 *
 * Was: Prüft das Protokoll und gibt ein `URL`-Objekt + normalisierten String zurück.
 * Warum: Nutzer fügen gelegentlich URLs ohne Protokoll ein (z. B. `youtu.be/...`).
 */
export function normalizeEmbedInputUrl(
	rawUrl: string,
): { normalized: string; parsed: URL } | null {
	const trimmed = rawUrl.trim();
	if (!trimmed || /\s/.test(trimmed)) return null;

	const candidate = /^https?:\/\//i.test(trimmed)
		? trimmed
		: `https://${trimmed}`;

	try {
		const parsed = new URL(candidate);
		if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
			return null;
		}
		return { normalized: candidate, parsed };
	} catch {
		return null;
	}
}

/**
 * Prüft, ob eine URL von einem der unterstützten Embed-Anbieter stammt, und gibt
 * die zugehörigen Embed-Metadaten zurück.
 *
 * Was: Führt alle Anbieter-Parser der Reihe nach aus und gibt den ersten Treffer zurück.
 * Warum: Einheitlicher Einstiegspunkt für `EmbedComponent`, `EmbedUrlModal` und
 * die „In Embed umwandeln“-Schaltfläche im `FloatingLinkEditorPlugin`.
 */
export function parseEmbedUrl(rawUrl: string): ParsedEmbed | null {
	const normalizedResult = normalizeEmbedInputUrl(rawUrl);
	if (!normalizedResult) return null;

	const { normalized, parsed } = normalizedResult;
	return (
		parseYouTube(parsed, normalized) ??
		parseX(parsed, normalized) ??
		parseInstagram(parsed, normalized) ??
		parseVimeo(parsed, normalized) ??
		parseFigma(parsed, normalized) ??
		parseLoom(parsed, normalized) ??
		parseCodePen(parsed, normalized)
	);
}
