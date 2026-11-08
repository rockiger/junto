import { hasMod, type KeyChord } from "../../../../lib/shortcuts/keyboard";

/**
 * Editor formatting chords. Digit shortcuts use `code` (Digit7, …) so they
 * follow the physical key on a German keyboard, where Shift+7 produces `/`.
 */
export type EditorShortcut =
	| { kind: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6 }
	| { kind: "numbered-list" }
	| { kind: "bullet-list" }
	| { kind: "code-block" }
	| { kind: "quote" }
	| { kind: "link" }
	| { kind: "strikethrough" }
	| { kind: "inline-code" };

const HEADING_LEVEL: Record<string, 1 | 2 | 3 | 4 | 5 | 6> = {
	Digit1: 1,
	Digit2: 2,
	Digit3: 3,
	Digit4: 4,
	Digit5: 5,
	Digit6: 6,
};

/**
 * Ctrl/Cmd+Enter saves and closes the editor. Lexical otherwise treats it as
 * a normal Enter and inserts a paragraph. Shift+Enter stays a line break.
 */
export function isSaveEnter(event: KeyChord): boolean {
	return (
		event.key === "Enter" && hasMod(event) && !event.altKey && !event.shiftKey
	);
}

/** Returns the formatting action for this keydown, or null. */
export function matchEditorShortcut(event: KeyChord): EditorShortcut | null {
	if (!hasMod(event) || event.repeat) return null;
	const code = event.code ?? "";

	if (event.altKey && !event.shiftKey) {
		const level = HEADING_LEVEL[code];
		return level ? { kind: "heading", level } : null;
	}
	if (event.altKey) return null;

	if (event.shiftKey) {
		if (code === "Digit7") return { kind: "numbered-list" };
		if (code === "Digit8") return { kind: "bullet-list" };
		if (code === "Digit9") return { kind: "quote" };
		if (code === "Digit0") return { kind: "code-block" };
		if (event.key.toLowerCase() === "x") return { kind: "strikethrough" };
		return null;
	}

	if (event.key.toLowerCase() === "k") return { kind: "link" };
	if (event.key.toLowerCase() === "e") return { kind: "inline-code" };
	return null;
}
