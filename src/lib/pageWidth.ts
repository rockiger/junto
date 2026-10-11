/**
 * Seitenbreite eines Dokuments.
 *
 * Drei Stufen, von schmal nach breit: readable (640px), wide (960px), full
 * (keine Grenze). readable ist der Standard und wird nicht ins Markdown
 * geschrieben, damit Dokumente ohne Frontmatter unverändert bleiben.
 * wide und full stehen als `pageWidth` im Frontmatter.
 *
 * Der frühere Wert `reduced` wird beim Lesen als readable behandelt.
 * Die Pixelwerte müssen zu `--page-readable-max-width` und
 * `--page-wide-max-width` in Lexical.css passen.
 */
export const PAGE_WIDTH_READABLE = "readable" as const;
export const PAGE_WIDTH_WIDE = "wide" as const;
export const PAGE_WIDTH_FULL = "full" as const;

export const PAGE_WIDTHS = [
	PAGE_WIDTH_READABLE,
	PAGE_WIDTH_WIDE,
	PAGE_WIDTH_FULL,
] as const;

export type PageWidth = (typeof PAGE_WIDTHS)[number];

export function isPageWidth(value: string): value is PageWidth {
	return (PAGE_WIDTHS as readonly string[]).includes(value);
}

export const DEFAULT_PAGE_WIDTH: PageWidth = PAGE_WIDTH_READABLE;

/** Früherer Frontmatter-Wert, vor der dritten Breite. */
const LEGACY_PAGE_WIDTH_REDUCED = "reduced";

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;
const PAGE_WIDTH_RE = /^pageWidth:\s*(readable|wide|full|reduced)\s*$/m;

export const PAGE_READING_MAX_WIDTH_PX = 640;
export const PAGE_WIDE_MAX_WIDTH_PX = 960;

function normalizePageWidth(value: string | undefined): PageWidth {
	if (value === LEGACY_PAGE_WIDTH_REDUCED || value === PAGE_WIDTH_READABLE) {
		return PAGE_WIDTH_READABLE;
	}
	if (value === PAGE_WIDTH_WIDE || value === PAGE_WIDTH_FULL) {
		return value;
	}
	return DEFAULT_PAGE_WIDTH;
}

export function parsePageContent(content: string): {
	pageWidth: PageWidth;
	body: string;
} {
	const match = content.match(FRONTMATTER_RE);
	if (!match) {
		return { pageWidth: DEFAULT_PAGE_WIDTH, body: content };
	}

	const widthMatch = match[1].match(PAGE_WIDTH_RE);
	const pageWidth = normalizePageWidth(widthMatch?.[1]);
	const body = content.slice(match[0].length);

	return { pageWidth, body };
}

export function serializePageContent(
	body: string,
	pageWidth: PageWidth,
): string {
	if (pageWidth === DEFAULT_PAGE_WIDTH) {
		return body;
	}

	return `---\npageWidth: ${pageWidth}\n---\n${body}`;
}
