/**
 * Kuratierte Farbpaletten und CSS-Style-Helfer für Textfarbe und Textmarker.
 *
 * Was: Stellt abgestimmte Farboptionen (`TEXT_COLORS`, `HIGHLIGHT_COLORS`) sowie
 * sichere Parser-/Merger-Funktionen für Lexicals `TextNode.__style` bereit.
 * Warum: Eine feste, kontrastgeprüfte Palette sorgt für konsistente Lesbarkeit auf
 * hellem Papier-Hintergrund, vermeidet unleserliche Zufallsfarben und hält das
 * serialisierte Markdown sauber und deterministisch.
 * Wie: Speichert Farben als normalisierte Hex-Werte und liest/schreibt ausschließlich
 * validierte `color`- und `background-color`-Deklarationen.
 */

export interface TextColorOption {
	/** Menschenlesbarer Name für Tooltips und Screenreader. */
	label: string;
	/** Normalisierter CSS-Hex-Wert (Kleinbuchstaben). */
	value: string;
}

/**
 * Kuratierte Textfarben mit gutem Kontrast auf weißem Seitenhintergrund.
 *
 * Was: 9 gesättigte, gut lesbare Vordergrundfarben für Hervorhebungen im Fließtext.
 * Warum: Zu helle Gelb-/Pastelltöne sind als Schriftfarbe schwer lesbar; diese
 * Auswahl orientiert sich am Design-System (u. a. Google-Blau `#1a73e8`).
 */
export const TEXT_COLORS: readonly TextColorOption[] = [
	{ label: "Gray", value: "#6b7280" },
	{ label: "Brown", value: "#92400e" },
	{ label: "Red", value: "#dc2626" },
	{ label: "Orange", value: "#ea580c" },
	{ label: "Amber", value: "#b45309" },
	{ label: "Green", value: "#15803d" },
	{ label: "Teal", value: "#0f766e" },
	{ label: "Blue", value: "#1a73e8" },
	{ label: "Purple", value: "#7e22ce" },
];

/**
 * Kuratierte Textmarker-Farben (Pastell-Hintergründe).
 *
 * Was: 9 helle Hintergrundfarben nach dem Vorbild klassischer Textmarker.
 * Warum: Garantiert hohen Kontrast zur Standard-Textfarbe (`#3c4043`), sodass
 * markierte Passagen ohne Mühe lesbar bleiben.
 */
export const HIGHLIGHT_COLORS: readonly TextColorOption[] = [
	{ label: "Yellow", value: "#fef08a" },
	{ label: "Green", value: "#bbf7d0" },
	{ label: "Blue", value: "#bfdbfe" },
	{ label: "Pink", value: "#fbcfe8" },
	{ label: "Orange", value: "#fed7aa" },
	{ label: "Purple", value: "#e9d5ff" },
	{ label: "Red", value: "#fecaca" },
	{ label: "Teal", value: "#99f6e4" },
	{ label: "Gray", value: "#e5e7eb" },
];

const SAFE_HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const SAFE_FUNC_COLOR_RE =
	/^(?:rgb|rgba|hsl|hsla)\(\s*[0-9.,%\s/]+\s*\)$/i;
const SAFE_NAMED_COLOR_RE = /^[a-z]{3,20}$/i;

/**
 * Prüft, ob ein CSS-Farbwert sicher in Inline-Styles verwendet werden darf.
 *
 * Was: Validiert Hex-, `rgb()`/`hsl()`- und einfache CSS-Farbnamen.
 * Warum: Schützt beim Import externer Markdown-Dateien vor CSS-Injection
 * (z. B. `url(...)`, `expression(...)` oder eingeschleusten Semikolons).
 * Wie: Testet den getrimmten String gegen strikte Whitelist-RegExes.
 */
export function isSafeCssColor(value: string): boolean {
	const trimmed = value.trim();
	if (!trimmed) return false;
	return (
		SAFE_HEX_COLOR_RE.test(trimmed) ||
		SAFE_FUNC_COLOR_RE.test(trimmed) ||
		SAFE_NAMED_COLOR_RE.test(trimmed)
	);
}

/**
 * Normalisiert einen CSS-Farbwert für konsistente Vergleiche und Markdown-Export.
 *
 * Was: Trimmt Whitespace und vereinheitlicht Hex-Schreibweise auf Kleinbuchstaben.
 * Warum: Verhindert unnötige Diffs beim Markdown-Roundtrip und sorgt dafür, dass
 * aktive Swatches in der Toolbar auch bei Groß-/Kleinschreibung erkannt werden.
 * Wie: Gibt getrimmten Kleinbuchstaben-String zurück (leer bei leerer Eingabe).
 */
export function normalizeColorValue(value: string): string {
	return value.trim().toLowerCase();
}

export interface ParsedInlineTextStyle {
	backgroundColor: string | null;
	color: string | null;
}

/**
 * Extrahiert `color` und `background-color` aus einem Lexical-`TextNode`-Style-String.
 *
 * Was: Liest die beiden Farb-Properties aus einer CSS-Deklarationsliste.
 * Warum: Wird sowohl vom Markdown-Export als auch vom Import-Merger benötigt, um
 * Textfarbe und Textmarker unabhängig voneinander zu verarbeiten.
 * Wie: Zerlegt den Style-String am Semikolon, trennt am ersten Doppelpunkt und
 * übernimmt nur validierte Farbwerte über `isSafeCssColor`.
 */
export function parseInlineTextStyle(style: string): ParsedInlineTextStyle {
	let color: string | null = null;
	let backgroundColor: string | null = null;

	if (!style) {
		return { backgroundColor, color };
	}

	for (const declaration of style.split(";")) {
		const colonIndex = declaration.indexOf(":");
		if (colonIndex === -1) continue;
		const prop = declaration.slice(0, colonIndex).trim().toLowerCase();
		const rawValue = declaration.slice(colonIndex + 1).trim();
		if (!isSafeCssColor(rawValue)) continue;

		if (prop === "color") {
			color = normalizeColorValue(rawValue);
		} else if (prop === "background-color") {
			backgroundColor = normalizeColorValue(rawValue);
		}
	}

	return { backgroundColor, color };
}

/**
 * Aktualisiert `color` und/oder `background-color` in einem bestehenden CSS-Style-String.
 *
 * Was: Fügt Farb-Properties hinzu, ersetzt sie oder entfernt sie (`null`), während
 * alle übrigen CSS-Deklarationen erhalten bleiben.
 * Warum: Beim rekursiven Markdown-Import verschachtelter Tags
 * (`<mark ...><span ...>...</span></mark>`) darf der innere Transformer den Stil
 * des äußeren nicht überschreiben.
 * Wie: Parst bestehende Deklarationen in eine Map, wendet den Patch an und
 * serialisiert wieder als kanonischen `prop: value;`-String.
 */
export function mergeInlineTextStyle(
	currentStyle: string,
	patch: Partial<ParsedInlineTextStyle>,
): string {
	const entries = new Map<string, string>();

	if (currentStyle) {
		for (const declaration of currentStyle.split(";")) {
			const colonIndex = declaration.indexOf(":");
			if (colonIndex === -1) continue;
			const prop = declaration.slice(0, colonIndex).trim().toLowerCase();
			const val = declaration.slice(colonIndex + 1).trim();
			if (prop && val) {
				entries.set(prop, val);
			}
		}
	}

	if ("color" in patch) {
		if (patch.color && isSafeCssColor(patch.color)) {
			entries.set("color", normalizeColorValue(patch.color));
		} else {
			entries.delete("color");
		}
	}

	if ("backgroundColor" in patch) {
		if (patch.backgroundColor && isSafeCssColor(patch.backgroundColor)) {
			entries.set("background-color", normalizeColorValue(patch.backgroundColor));
		} else {
			entries.delete("background-color");
		}
	}

	if (entries.size === 0) return "";

	return `${Array.from(entries.entries())
		.map(([prop, val]) => `${prop}: ${val}`)
		.join("; ")};`;
}
