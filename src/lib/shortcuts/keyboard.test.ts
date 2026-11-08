import { describe, expect, it } from "bun:test";
import {
	isSaveEnter,
	matchEditorShortcut,
} from "../../components/Editor/lexical/plugins/editorShortcuts";
import {
	isHelpModSlash,
	isHelpQuestionMark,
	isPlainKey,
	isSearchModK,
	isSearchModP,
	isSearchSlash,
} from "./keyboard";

describe("global shortcut chords", () => {
	it("keeps slash and question mark, and accepts the second chord", () => {
		expect(isSearchSlash({ key: "/" })).toBe(true);
		expect(isSearchSlash({ key: "/", shiftKey: true })).toBe(true);
		expect(isSearchSlash({ key: "/", ctrlKey: true })).toBe(false);
		expect(isSearchModP({ key: "p", ctrlKey: true })).toBe(true);
		expect(isSearchModK({ key: "k", metaKey: true })).toBe(true);

		expect(isHelpQuestionMark({ key: "?" })).toBe(true);
		expect(
			isHelpModSlash({ key: "/", code: "Slash", ctrlKey: true }, true),
		).toBe(true);
	});

	it("lets a German Ctrl+/ insert a numbered list while editing", () => {
		const germanSlash = {
			key: "/",
			code: "Digit7",
			ctrlKey: true,
			shiftKey: true,
		};
		expect(isHelpModSlash(germanSlash, true)).toBe(false);
		expect(isHelpModSlash(germanSlash, false)).toBe(true);
		expect(matchEditorShortcut(germanSlash)).toEqual({ kind: "numbered-list" });
	});

	it("does not treat shifted letters as plain shortcuts", () => {
		expect(isPlainKey({ key: "c" }, "c")).toBe(true);
		expect(isPlainKey({ key: "c", ctrlKey: true }, "c")).toBe(false);
		expect(isPlainKey({ key: "C", shiftKey: true }, "c")).toBe(false);
	});
});

describe("editor shortcut chords", () => {
	it("matches the help-dialog formatting chords", () => {
		expect(
			matchEditorShortcut({
				key: "2",
				code: "Digit2",
				ctrlKey: true,
				altKey: true,
			}),
		).toEqual({ kind: "heading", level: 2 });
		expect(
			matchEditorShortcut({
				key: "8",
				code: "Digit8",
				metaKey: true,
				shiftKey: true,
			}),
		).toEqual({ kind: "bullet-list" });
		expect(
			matchEditorShortcut({
				key: "9",
				code: "Digit9",
				ctrlKey: true,
				shiftKey: true,
			}),
		).toEqual({ kind: "quote" });
		expect(
			matchEditorShortcut({
				key: "0",
				code: "Digit0",
				ctrlKey: true,
				shiftKey: true,
			}),
		).toEqual({ kind: "code-block" });
		expect(matchEditorShortcut({ key: "k", ctrlKey: true })).toEqual({
			kind: "link",
		});
		expect(
			matchEditorShortcut({ key: "x", ctrlKey: true, shiftKey: true }),
		).toEqual({ kind: "strikethrough" });
		expect(matchEditorShortcut({ key: "e", metaKey: true })).toEqual({
			kind: "inline-code",
		});
	});

	it("treats Ctrl/Cmd+Enter as save, and Shift+Enter as a line break", () => {
		expect(isSaveEnter({ key: "Enter", ctrlKey: true })).toBe(true);
		expect(isSaveEnter({ key: "Enter", metaKey: true })).toBe(true);
		expect(isSaveEnter({ key: "Enter", ctrlKey: true, shiftKey: true })).toBe(
			false,
		);
		expect(isSaveEnter({ key: "Enter" })).toBe(false);
	});
});
