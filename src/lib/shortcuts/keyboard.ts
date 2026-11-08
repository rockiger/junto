/**
 * Shared keyboard-shortcut checks.
 *
 * Plain letters (`e`, `c`, `f`, `r`, `/`, `?`) must not fire while the user
 * is typing. Chord shortcuts use `event.key` or `event.code` so a German
 * keyboard still matches: `/` is Shift+7, and Ctrl+/ is Ctrl+Shift+7.
 */

export type KeyChord = {
	key: string;
	code?: string;
	ctrlKey?: boolean;
	metaKey?: boolean;
	altKey?: boolean;
	shiftKey?: boolean;
	repeat?: boolean;
};

/** Ctrl on Windows/Linux, Cmd on macOS. */
export function hasMod(event: KeyChord): boolean {
	return Boolean(event.ctrlKey || event.metaKey);
}

/** A letter or symbol with no Ctrl, Cmd, Alt, or Shift. */
export function isPlainKey(event: KeyChord, key: string): boolean {
	return (
		event.key === key &&
		!event.repeat &&
		!hasMod(event) &&
		!event.altKey &&
		!event.shiftKey
	);
}

/** Input, textarea, select, or an editable content surface. */
export function isEditableTarget(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) return false;
	if (target.isContentEditable) return true;
	const tag = target.tagName;
	return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

/** The wiki editor accepts typed characters only while it is editable. */
export function isEditorEditableTarget(target: EventTarget | null): boolean {
	return target instanceof HTMLElement && target.isContentEditable;
}

/**
 * A dialog, menu, or the open slash/block picker.
 * The Lexical typeahead anchor stays in the document, so a bare listbox is
 * not treated as open.
 */
export function hasOpenOverlay(): boolean {
	if (typeof document === "undefined") return false;
	return (
		document.querySelector(
			'[role="dialog"], [role="alertdialog"], [role="menu"], .draggable-block-component-picker',
		) != null
	);
}

/** `/` opens search. Shift is allowed so German Shift+7 still matches. */
export function isSearchSlash(event: KeyChord): boolean {
	return (
		event.key === "/" && !event.repeat && !hasMod(event) && !event.altKey
	);
}

/** Ctrl/Cmd+P focuses search from anywhere, including the editor. */
export function isSearchModP(event: KeyChord): boolean {
	return (
		hasMod(event) &&
		!event.altKey &&
		!event.shiftKey &&
		!event.repeat &&
		event.key.toLowerCase() === "p"
	);
}

/** Ctrl/Cmd+K focuses search. The editor uses the same chord to insert a link. */
export function isSearchModK(event: KeyChord): boolean {
	return (
		hasMod(event) &&
		!event.altKey &&
		!event.shiftKey &&
		!event.repeat &&
		event.key.toLowerCase() === "k"
	);
}

/** `?` opens help. Shift is implied by the character. */
export function isHelpQuestionMark(event: KeyChord): boolean {
	return event.key === "?" && !event.repeat && !hasMod(event) && !event.altKey;
}

/**
 * Ctrl/Cmd+/ opens help.
 * On a German keyboard that chord is Ctrl+Shift+7, which inserts a numbered
 * list while the editor is editable, so the help chord yields in that case.
 */
export function isHelpModSlash(
	event: KeyChord,
	editorEditable: boolean,
): boolean {
	if (!hasMod(event) || event.altKey || event.repeat) return false;
	if (event.code === "Slash" && !event.shiftKey) return true;
	if (event.key === "/" && event.shiftKey && !editorEditable) return true;
	return false;
}
