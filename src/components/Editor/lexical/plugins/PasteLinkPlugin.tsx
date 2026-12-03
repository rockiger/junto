/**
 * PasteLinkPlugin: Wandelt eingefügte URLs im Lexical-Editor direkt in
 * `WikiLinkNode`-Links um – sowohl am Cursor als auch über markiertem Text.
 *
 * Warum eigenes Plugin statt `<LinkPlugin validateUrl={...} />`?
 * Lexicals eingebauter Paste-Handler reagiert nur bei markiertem Text,
 * normalisiert protokolllose Domains wie `spiegel.de` nicht zu `https://...`
 * und würde über `validateUrl` gleichzeitig `TOGGLE_LINK_COMMAND` (z. B.
 * interne `/page/{id}`-Links aus der Toolbar) mitfiltern.
 *
 * Wie: Registriert einen `PASTE_COMMAND`-Handler auf `COMMAND_PRIORITY_LOW`
 * (nach `ImagesPlugin`, damit Bild-URLs weiterhin Bilder bleiben), prüft den
 * Plain-Text der Zwischenablage mit `parsePastedLinkUrl` und erstellt bzw.
 * umschließt den Link über `WikiLinkNode` / `$toggleLink`.
 */

import { $isCodeNode } from "@lexical/code-core";
import { $isLinkNode, $toggleLink } from "@lexical/link";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { $findMatchingParent } from "@lexical/utils";
import {
	$createTextNode,
	$getSelection,
	$isRangeSelection,
	COMMAND_PRIORITY_LOW,
	type LexicalEditor,
	type LexicalNode,
	PASTE_COMMAND,
	type PasteCommandType,
} from "lexical";
import { useEffect } from "react";
import { $createWikiLinkNode } from "../nodes/WikiLinkNode";

/**
 * Ergebnis einer erkannten URL aus der Zwischenablage.
 * `href` ist immer navigierbar (mit Protokoll), `text` behält die
 * ursprüngliche Schreibweise des eingefügten Strings (z. B. `spiegel.de`).
 */
export interface ParsedPastedLink {
	href: string;
	text: string;
}

/**
 * Protokolllose Domains wie `spiegel.de`, `www.spiegel.de/politik` oder
 * `münchen.de:8080/pfad`.
 * Warum strikte Label-Regel: Verhindert Fehltrigger bei Zahlen (`3.14`),
 * Abkürzungen (`z.B.`), E-Mails (`a@b.de`) oder Schemata (`javascript:...`).
 */
const BARE_DOMAIN_RE =
	/^(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\.)+([a-z]{2,63}|xn--[a-z0-9]{2,59})(?::\d{1,5})?(?:[/?#]\S*)?$/iu;

/**
 * Häufige Datei- und Code-Endungen, die keine IANA-TLDs sind.
 * Warum: Verhindert, dass eingefügte Dateinamen oder Code-Ausdrücke wie
 * `package.json`, `index.tsx` oder `console.log` ungewollt verlinkt werden.
 * Wie: Wird nur bei protokolllosen Eingaben gegen die erkannte TLD geprüft.
 */
const NON_TLD_EXTENSIONS = new Set([
	"cjs",
	"css",
	"csv",
	"doc",
	"docx",
	"env",
	"gif",
	"htm",
	"html",
	"ini",
	"jpeg",
	"jpg",
	"js",
	"json",
	"jsx",
	"lock",
	"log",
	"mjs",
	"pdf",
	"png",
	"ppt",
	"pptx",
	"scss",
	"svg",
	"toml",
	"ts",
	"tsx",
	"txt",
	"webp",
	"xls",
	"xlsx",
	"xml",
	"yaml",
	"yml",
]);

/**
 * Prüft und normalisiert einen aus der Zwischenablage gelesenen Text als URL.
 *
 * Was: Erkennt vollständige `http://`-/`https://`-URLs sowie bare Domains
 * (`spiegel.de`, `www.spiegel.de/artikel`) und gibt `{ href, text }` zurück.
 * Warum: Bare Domains brauchen ein `https://`-Präfix als `href`, sonst
 * behandelt der Browser sie als relative Pfade und `linkPopupHref` lehnt sie ab.
 * Wie: Trimmt Whitespace, schließt Leerzeichen und unsichere Schemata aus und
 * validiert den finalen `href` zusätzlich mit dem Standard-`URL`-Parser.
 */
export function parsePastedLinkUrl(rawText: string): ParsedPastedLink | null {
	const text = rawText.trim();
	if (!text || /\s/.test(text) || text.startsWith("//")) {
		return null;
	}

	if (/^https?:\/\//i.test(text)) {
		try {
			const parsed = new URL(text);
			const isValidHost =
				parsed.hostname === "localhost" ||
				parsed.hostname.includes(".") ||
				parsed.hostname.startsWith("[");
			if (!isValidHost) return null;
			return { href: text, text };
		} catch {
			return null;
		}
	}

	const bareMatch = BARE_DOMAIN_RE.exec(text);
	if (!bareMatch) {
		return null;
	}

	const tld = bareMatch[1].toLowerCase();
	if (NON_TLD_EXTENSIONS.has(tld)) {
		return null;
	}

	const href = `https://${text}`;
	try {
		new URL(href);
		return { href, text };
	} catch {
		return null;
	}
}

/**
 * Prüft, ob ein Node ein Code-Block ist oder innerhalb eines Code-Blocks liegt.
 * Warum: In Code-Blöcken darf eingefügter Text nicht in Links verwandelt werden.
 */
function $isInsideCodeBlock(node: LexicalNode): boolean {
	return (
		$isCodeNode(node) || $findMatchingParent(node, $isCodeNode) !== null
	);
}

/**
 * Verarbeitet ein `PASTE_COMMAND`, wenn die Zwischenablage eine einzelne URL
 * enthält.
 *
 * Was:
 * - Bei markiertem Text (nicht nur Whitespace): macht die Auswahl per
 *   `$toggleLink` zum Link mit der eingefügten URL als Ziel (erhält dabei
 *   Inline-Formatierungen wie Fett/Kursiv und erzeugt über Node-Replacement
 *   einen `WikiLinkNode`).
 * - Ohne Markierung (oder nur Whitespace markiert): fügt direkt einen
 *   `WikiLinkNode` mit dem eingefügten Text als Label und normalisiertem `href`
 *   ein.
 * Warum: Entspricht dem gewohnten Verhalten moderner Editoren (Notion, Slack)
 * und erspart den Umweg über den Link-Dialog.
 * Wie: Überspringt Read-Only-Editoren, Dateianhänge, Code-Blöcke, Inline-Code
 * sowie eingefügte URLs innerhalb eines bestehenden Links am Cursor.
 */
function $handlePasteLink(
	editor: LexicalEditor,
	event: PasteCommandType,
): boolean {
	if (!editor.isEditable()) return false;
	if (!("clipboardData" in event) || !event.clipboardData) return false;
	// Datei-Pastes (z. B. Screenshots) unverändert an ImagesPlugin / Browser durchreichen.
	if (event.clipboardData.files && event.clipboardData.files.length > 0) {
		return false;
	}

	const plainText = event.clipboardData.getData("text/plain");
	const parsed = parsePastedLinkUrl(plainText);
	if (!parsed) return false;

	const selection = $getSelection();
	if (!$isRangeSelection(selection)) return false;

	const anchorNode = selection.anchor.getNode();
	const focusNode = selection.focus.getNode();
	if (
		$isInsideCodeBlock(anchorNode) ||
		$isInsideCodeBlock(focusNode) ||
		selection.getNodes().some($isInsideCodeBlock)
	) {
		return false;
	}

	const hasSelectedText =
		!selection.isCollapsed() && selection.getTextContent().trim().length > 0;

	if (hasSelectedText) {
		event.preventDefault();
		$toggleLink(parsed.href);
		return true;
	}

	// Am Cursor in Inline-Code oder innerhalb eines bestehenden Links normalen Paste zulassen,
	// damit kein Inline-Code aufgebrochen und kein verschachtelter Link erzeugt wird.
	if (
		selection.hasFormat("code") ||
		$findMatchingParent(anchorNode, $isLinkNode) !== null
	) {
		return false;
	}

	event.preventDefault();
	const link = $createWikiLinkNode(parsed.href);
	link.append($createTextNode(parsed.text));
	selection.insertNodes([link]);
	return true;
}

/**
 * Registriert den Paste-Link-Handler direkt an einer `LexicalEditor`-Instanz.
 *
 * Warum separat exportiert: Ermöglicht Headless-Unit-Tests ohne React-Mount
 * (analog zu `registerBlockExit`).
 */
export function registerPasteLink(editor: LexicalEditor): () => void {
	return editor.registerCommand(
		PASTE_COMMAND,
		(event) => $handlePasteLink(editor, event),
		COMMAND_PRIORITY_LOW,
	);
}

/**
 * React-Plugin, das `registerPasteLink` im aktuellen `LexicalComposer`-Kontext
 * registriert und beim Unmount wieder abmeldet.
 */
export default function PasteLinkPlugin() {
	const [editor] = useLexicalComposerContext();
	useEffect(() => registerPasteLink(editor), [editor]);
	return null;
}
