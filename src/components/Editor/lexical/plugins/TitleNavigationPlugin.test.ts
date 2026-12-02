import { describe, expect, it } from "bun:test";
import {
	$createCodeHighlightNode,
	$createCodeNode,
	CodeHighlightNode,
	CodeNode,
	registerCodeHighlighting,
} from "@lexical/code";
import { createHeadlessEditor } from "@lexical/headless";
import {
	$createListItemNode,
	$createListNode,
	ListItemNode,
	ListNode,
} from "@lexical/list";
import {
	$createLineBreakNode,
	$createParagraphNode,
	$createRangeSelection,
	$createTextNode,
	$getRoot,
	$isElementNode,
	$setSelection,
	KEY_ARROW_UP_COMMAND,
	type LexicalEditor,
} from "lexical";
import { registerBlockExit } from "./BlockExitPlugin";
import { registerTitleNavigation } from "./TitleNavigationPlugin";

function createEditor(onFocusTitle: () => boolean, withBlockExit = false) {
	const editor = createHeadlessEditor({
		nodes: [CodeNode, CodeHighlightNode, ListNode, ListItemNode],
		onError: (error) => {
			throw error;
		},
	});
	if (withBlockExit) {
		registerCodeHighlighting(editor);
		registerBlockExit(editor);
	}
	registerTitleNavigation(editor, onFocusTitle);
	return editor;
}

function pressArrowUp(
	editor: LexicalEditor,
	partial: Partial<KeyboardEvent> = {},
): { defaultPrevented: boolean } {
	let defaultPrevented = false;
	const event = {
		altKey: false,
		ctrlKey: false,
		metaKey: false,
		preventDefault() {
			defaultPrevented = true;
		},
		shiftKey: false,
		...partial,
	} as KeyboardEvent;

	editor.update(
		() => {
			editor.dispatchCommand(KEY_ARROW_UP_COMMAND, event);
		},
		{ discrete: true },
	);

	return { defaultPrevented };
}

describe("title navigation", () => {
	it("focuses the title input on ArrowUp from the first paragraph", () => {
		let focused = 0;
		const editor = createEditor(() => {
			focused += 1;
			return true;
		});

		editor.update(
			() => {
				const first = $createParagraphNode();
				const text = $createTextNode("Hello world");
				first.append(text);
				$getRoot().append(first);
				text.select(5, 5);
			},
			{ discrete: true },
		);

		const { defaultPrevented } = pressArrowUp(editor);

		expect(focused).toBe(1);
		expect(defaultPrevented).toBe(true);
	});

	it("does not focus the title input on ArrowUp from the second paragraph", () => {
		let focused = 0;
		const editor = createEditor(() => {
			focused += 1;
			return true;
		});

		editor.update(
			() => {
				const first = $createParagraphNode().append($createTextNode("Line 1"));
				const second = $createParagraphNode().append($createTextNode("Line 2"));
				$getRoot().append(first, second);
				second.selectStart();
			},
			{ discrete: true },
		);

		const { defaultPrevented } = pressArrowUp(editor);

		expect(focused).toBe(0);
		expect(defaultPrevented).toBe(false);
	});

	it("does not focus the title input after a soft line break in the first paragraph", () => {
		let focused = 0;
		const editor = createEditor(() => {
			focused += 1;
			return true;
		});

		editor.update(
			() => {
				const first = $createParagraphNode();
				const line1 = $createTextNode("Line 1");
				const line2 = $createTextNode("Line 2");
				first.append(line1, $createLineBreakNode(), line2);
				$getRoot().append(first);
				line2.select(2, 2);
			},
			{ discrete: true },
		);

		const { defaultPrevented } = pressArrowUp(editor);

		expect(focused).toBe(0);
		expect(defaultPrevented).toBe(false);
	});

	it("distinguishes first and second list items in a leading list", () => {
		let focused = 0;
		const editor = createEditor(() => {
			focused += 1;
			return true;
		});

		editor.update(
			() => {
				const list = $createListNode("bullet");
				const item1 = $createListItemNode().append($createTextNode("First"));
				const item2 = $createListItemNode().append($createTextNode("Second"));
				list.append(item1, item2);
				$getRoot().append(list);
				item2.selectStart();
			},
			{ discrete: true },
		);

		expect(pressArrowUp(editor).defaultPrevented).toBe(false);
		expect(focused).toBe(0);

		editor.update(
			() => {
				const list = $getRoot().getFirstChild();
				const firstItem = $isElementNode(list) ? list.getFirstChild() : null;
				if ($isElementNode(firstItem)) {
					firstItem.selectEnd();
				}
			},
			{ discrete: true },
		);

		expect(pressArrowUp(editor).defaultPrevented).toBe(true);
		expect(focused).toBe(1);
	});

	it("ignores ArrowUp with modifier keys or non-collapsed selections", () => {
		let focused = 0;
		const editor = createEditor(() => {
			focused += 1;
			return true;
		});

		editor.update(
			() => {
				const first = $createParagraphNode();
				const text = $createTextNode("Hello");
				first.append(text);
				$getRoot().append(first);
				text.select(2, 2);
			},
			{ discrete: true },
		);

		expect(pressArrowUp(editor, { shiftKey: true }).defaultPrevented).toBe(
			false,
		);
		expect(pressArrowUp(editor, { altKey: true }).defaultPrevented).toBe(false);
		expect(pressArrowUp(editor, { ctrlKey: true }).defaultPrevented).toBe(
			false,
		);
		expect(pressArrowUp(editor, { metaKey: true }).defaultPrevented).toBe(
			false,
		);

		editor.update(
			() => {
				const first = $getRoot().getFirstChild();
				const text = $isElementNode(first) ? first.getFirstChild() : null;
				if (text) {
					const selection = $createRangeSelection();
					selection.anchor.set(text.getKey(), 0, "text");
					selection.focus.set(text.getKey(), 3, "text");
					$setSelection(selection);
				}
			},
			{ discrete: true },
		);

		expect(pressArrowUp(editor).defaultPrevented).toBe(false);
		expect(focused).toBe(0);
	});

	it("does nothing when the editor is read-only", () => {
		let focused = 0;
		const editor = createEditor(() => {
			focused += 1;
			return true;
		});

		editor.update(
			() => {
				const first = $createParagraphNode().append($createTextNode("Hello"));
				$getRoot().append(first);
				first.selectStart();
			},
			{ discrete: true },
		);
		editor.setEditable(false);

		const { defaultPrevented } = pressArrowUp(editor);

		expect(focused).toBe(0);
		expect(defaultPrevented).toBe(false);
	});

	it("lets BlockExitPlugin exit a leading code block first, then jumps to title", () => {
		let focused = 0;
		const editor = createEditor(() => {
			focused += 1;
			return true;
		}, true);

		editor.update(
			() => {
				const code = $createCodeNode();
				code.append($createCodeHighlightNode("const x = 1;"));
				$getRoot().append(code);
				code.selectStart();
			},
			{ discrete: true },
		);

		// First ArrowUp inserts a paragraph before the leading code block.
		pressArrowUp(editor);
		expect(focused).toBe(0);

		// Second ArrowUp from that new first paragraph jumps to the title input.
		const { defaultPrevented } = pressArrowUp(editor);
		expect(focused).toBe(1);
		expect(defaultPrevented).toBe(true);
	});
});
