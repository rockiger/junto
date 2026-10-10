import { describe, expect, it } from "bun:test";
import {
	$createCodeHighlightNode,
	$createCodeNode,
	$isCodeNode,
	CodeHighlightNode,
	CodeNode,
	registerCodeHighlighting,
} from "@lexical/code";
import { createHeadlessEditor } from "@lexical/headless";
import {
	$createLineBreakNode,
	$createParagraphNode,
	$createTextNode,
	$getRoot,
	$getSelection,
	$isRangeSelection,
	KEY_ARROW_DOWN_COMMAND,
	KEY_ARROW_UP_COMMAND,
	KEY_ENTER_COMMAND,
	type LexicalEditor,
} from "lexical";
import {
	$createLayoutContainerNode,
	LayoutContainerNode,
} from "../nodes/LayoutContainerNode";
import { $createLayoutItemNode, LayoutItemNode } from "../nodes/LayoutItemNode";
import { registerBlockExit } from "./BlockExitPlugin";

function createEditor() {
	const editor = createHeadlessEditor({
		nodes: [CodeNode, CodeHighlightNode, LayoutContainerNode, LayoutItemNode],
		onError: (error) => {
			throw error;
		},
	});
	registerCodeHighlighting(editor);
	registerBlockExit(editor);
	return editor;
}

function rootChildTypes(editor: LexicalEditor): string[] {
	let types: string[] = [];
	editor.read(() => {
		types = $getRoot()
			.getChildren()
			.map((node) => node.getType());
	});
	return types;
}

function selectionTopType(editor: LexicalEditor): string | null {
	let type: string | null = null;
	editor.read(() => {
		const selection = $getSelection();
		if (!$isRangeSelection(selection)) return;
		type = selection.anchor.getNode().getTopLevelElement()?.getType() ?? null;
	});
	return type;
}

function keyEvent(partial: Partial<KeyboardEvent> = {}): KeyboardEvent {
	return {
		altKey: false,
		ctrlKey: false,
		metaKey: false,
		preventDefault() {},
		shiftKey: false,
		...partial,
	} as KeyboardEvent;
}

function press(editor: LexicalEditor, command: typeof KEY_ARROW_DOWN_COMMAND) {
	const event = keyEvent();
	editor.update(
		() => {
			editor.dispatchCommand(command, event);
		},
		{ discrete: true },
	);
}

describe("block exit", () => {
	it("arrow down at the end of a trailing code block appends a paragraph", () => {
		const editor = createEditor();
		editor.update(
			() => {
				const code = $createCodeNode();
				code.append($createCodeHighlightNode("hello"));
				$getRoot().append(code);
				code.selectEnd();
			},
			{ discrete: true },
		);

		press(editor, KEY_ARROW_DOWN_COMMAND);

		expect(rootChildTypes(editor)).toEqual(["code", "paragraph"]);
		expect(selectionTopType(editor)).toBe("paragraph");
	});

	it("arrow down at the end of a code block moves into the next block", () => {
		const editor = createEditor();
		editor.update(
			() => {
				const code = $createCodeNode();
				code.append($createCodeHighlightNode("hello"));
				const paragraph = $createParagraphNode().append(
					$createTextNode("after"),
				);
				$getRoot().append(code, paragraph);
				code.selectEnd();
			},
			{ discrete: true },
		);

		press(editor, KEY_ARROW_DOWN_COMMAND);

		expect(rootChildTypes(editor)).toEqual(["code", "paragraph"]);
		expect(selectionTopType(editor)).toBe("paragraph");
	});

	it("arrow down inside a code line stays in the code block", () => {
		const editor = createEditor();
		editor.update(
			() => {
				const code = $createCodeNode();
				code.append($createCodeHighlightNode("hello"));
				$getRoot().append(code);
				code.selectStart();
			},
			{ discrete: true },
		);

		press(editor, KEY_ARROW_DOWN_COMMAND);

		expect(rootChildTypes(editor)).toEqual(["code"]);
		expect(selectionTopType(editor)).toBe("code");
	});

	it("arrow up at the start of a code block moves into the previous block", () => {
		const editor = createEditor();
		editor.update(
			() => {
				const paragraph = $createParagraphNode().append(
					$createTextNode("before"),
				);
				const code = $createCodeNode();
				code.append($createCodeHighlightNode("hello"));
				$getRoot().append(paragraph, code);
				code.selectStart();
			},
			{ discrete: true },
		);

		press(editor, KEY_ARROW_UP_COMMAND);

		expect(rootChildTypes(editor)).toEqual(["paragraph", "code"]);
		expect(selectionTopType(editor)).toBe("paragraph");
	});

	it("arrow up at the start of a leading code block inserts a paragraph", () => {
		const editor = createEditor();
		editor.update(
			() => {
				const code = $createCodeNode();
				code.append($createCodeHighlightNode("hello"));
				$getRoot().append(code);
				code.selectStart();
			},
			{ discrete: true },
		);

		press(editor, KEY_ARROW_UP_COMMAND);

		expect(rootChildTypes(editor)).toEqual(["paragraph", "code"]);
		expect(selectionTopType(editor)).toBe("paragraph");
	});

	it("arrow down at the end of a paragraph does not insert another paragraph", () => {
		const editor = createEditor();
		editor.update(
			() => {
				const paragraph = $createParagraphNode().append($createTextNode("hi"));
				$getRoot().append(paragraph);
				paragraph.selectEnd();
			},
			{ discrete: true },
		);

		press(editor, KEY_ARROW_DOWN_COMMAND);

		expect(rootChildTypes(editor)).toEqual(["paragraph"]);
	});

	it("arrow down at the end of an earlier code line stays in the block", () => {
		const editor = createEditor();
		editor.update(
			() => {
				const code = $createCodeNode();
				const firstLine = $createCodeHighlightNode("one");
				code.append(firstLine);
				code.append($createLineBreakNode());
				code.append($createCodeHighlightNode("two"));
				$getRoot().append(code);
				firstLine.selectEnd();
			},
			{ discrete: true },
		);

		press(editor, KEY_ARROW_DOWN_COMMAND);

		expect(rootChildTypes(editor)).toEqual(["code"]);
		expect(selectionTopType(editor)).toBe("code");
	});

	it("arrow down at the end of a trailing layout appends a paragraph", () => {
		const editor = createEditor();
		editor.update(
			() => {
				const paragraph = $createParagraphNode().append(
					$createTextNode("cell"),
				);
				const container = $createLayoutContainerNode("1fr");
				container.append($createLayoutItemNode().append(paragraph));
				$getRoot().append(container);
				paragraph.selectEnd();
			},
			{ discrete: true },
		);

		press(editor, KEY_ARROW_DOWN_COMMAND);

		expect(rootChildTypes(editor)).toEqual(["layout-container", "paragraph"]);
		expect(selectionTopType(editor)).toBe("paragraph");
	});

	it("ctrl+enter leaves a code block from the middle of a line", () => {
		const editor = createEditor();
		editor.update(
			() => {
				const code = $createCodeNode();
				code.append($createCodeHighlightNode("hello"));
				$getRoot().append(code);
				const text = code.getFirstDescendant();
				if (!$isCodeNode(code) || text === null) return;
				text.select(2, 2);
			},
			{ discrete: true },
		);

		const event = keyEvent({ ctrlKey: true });
		editor.update(
			() => {
				editor.dispatchCommand(KEY_ENTER_COMMAND, event);
			},
			{ discrete: true },
		);

		expect(rootChildTypes(editor)).toEqual(["code", "paragraph"]);
		expect(selectionTopType(editor)).toBe("paragraph");
	});
});
