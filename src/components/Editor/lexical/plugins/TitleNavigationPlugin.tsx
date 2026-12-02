/**
 * Keyboard navigation plugin between the Lexical editor and the page title input.
 *
 * What: Moves focus from the first visual line of the Lexical editor up to the
 * page title input (`input#editorInput`) when the user presses `ArrowUp`.
 *
 * Why: Allows seamless keyboard flow between the page title and the document
 * body without reaching for the mouse, while preserving normal `ArrowUp`
 * navigation on wrapped lines, nested blocks, and open overlays.
 *
 * How: Registers a `KEY_ARROW_UP_COMMAND` listener at `COMMAND_PRIORITY_EDITOR`
 * (lowest priority, so slash menus and block-exit handlers run first). When the
 * collapsed selection sits on the first visual line of the first top-level
 * block, it invokes `onFocusTitle` and prevents the default caret movement.
 */

import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import {
	$getRoot,
	$getSelection,
	$isElementNode,
	$isLineBreakNode,
	$isRangeSelection,
	COMMAND_PRIORITY_EDITOR,
	type ElementNode,
	KEY_ARROW_UP_COMMAND,
	type LexicalEditor,
	type LexicalNode,
	type RangeSelection,
} from "lexical";
import { hasOpenOverlay } from "../../../../lib/shortcuts/keyboard";
import { useEffect } from "react";

type TitleNavigationPluginProps = {
	/** Focuses the page title input and returns `true` when focus moved. */
	onFocusTitle?: () => boolean;
};

/**
 * Resolves the direct child of the Lexical root that contains `node`.
 *
 * What: Walks parent pointers up to the top-level block.
 * Why: Any selection outside the root's first child can never be on the first
 * editor line, giving a fast early exit before inspecting DOM geometry.
 * How: Iterates `getParent()` until the parent equals `$getRoot()`.
 */
function $getTopLevelBlock(node: LexicalNode): LexicalNode | null {
	const root = $getRoot();
	let current: LexicalNode | null = node;
	while (current !== null && current.getParent() !== root) {
		current = current.getParent();
	}
	return current;
}

/**
 * Checks whether a collapsed selection is on the first logical line of `block`
 * using only the Lexical node tree (no DOM layout required).
 *
 * What: Pure-Lexical fallback for headless environments or zero-height rects.
 * Why: Unit tests (`createHeadlessEditor`) and unmounted DOM nodes have no
 * layout boxes, yet still need accurate first-line detection for lists and
 * soft line breaks (`LineBreakNode`).
 * How: Descends into nested block containers (e.g. `ListNode` -> first
 * `ListItemNode`), then verifies no `LineBreakNode` precedes the anchor.
 */
function $isOnFirstLogicalLine(
	block: LexicalNode,
	selection: RangeSelection,
): boolean {
	const anchorNode = selection.anchor.getNode();
	let currentBlock: LexicalNode = block;

	// Descend through nested non-inline ElementNodes (e.g. ListNode -> ListItemNode).
	while ($isElementNode(currentBlock)) {
		const firstChild = currentBlock.getFirstChild();
		if (
			firstChild === null ||
			!$isElementNode(firstChild) ||
			firstChild.isInline()
		) {
			break;
		}
		if (anchorNode === currentBlock) {
			return selection.anchor.offset === 0;
		}
		// Anchor must live inside the first child block, not a later sibling block.
		let cursor: LexicalNode | null = anchorNode;
		let insideFirstChild = false;
		while (cursor !== null && cursor !== currentBlock) {
			if (cursor === firstChild) {
				insideFirstChild = true;
				break;
			}
			cursor = cursor.getParent();
		}
		if (!insideFirstChild) return false;
		currentBlock = firstChild;
	}

	if (!$isElementNode(currentBlock)) {
		return anchorNode === currentBlock;
	}

	return !$hasLineBreakBeforeAnchor(currentBlock, selection);
}

/**
 * Checks whether a `LineBreakNode` (`Shift+Enter`) appears before the selection
 * anchor inside a leaf block.
 *
 * What: Detects soft line breaks preceding the caret.
 * Why: Text after a `<br>` sits on line 2+ even though it shares the same
 * top-level `ParagraphNode`.
 * How: Walks the leaf block's children in document order up to the anchor's
 * direct child (or element offset) and returns `true` if any `LineBreakNode`
 * is encountered before the caret.
 */
function $hasLineBreakBeforeAnchor(
	leafBlock: ElementNode,
	selection: RangeSelection,
): boolean {
	const anchorNode = selection.anchor.getNode();
	const children = leafBlock.getChildren();

	if (anchorNode === leafBlock) {
		for (let i = 0; i < selection.anchor.offset && i < children.length; i++) {
			if ($isLineBreakNode(children[i])) return true;
		}
		return false;
	}

	// Find which direct child of `leafBlock` contains `anchorNode`.
	let anchorChild: LexicalNode | null = anchorNode;
	while (anchorChild !== null && anchorChild.getParent() !== leafBlock) {
		anchorChild = anchorChild.getParent();
	}

	for (const child of children) {
		if (child === anchorChild) return false;
		if ($isLineBreakNode(child)) return true;
	}

	return false;
}

/**
 * Finds the bounding rect of the first visual line inside `blockElem`.
 *
 * What: Computes the visual box of the very first line rendered in `blockElem`.
 * Why: Wrapped paragraphs and headings occupy multiple visual lines; comparing
 * against the first line's rect distinguishes visual line 1 from line 2+.
 * How: Locates the first non-empty text node and measures a collapsed `Range`
 * at offset 0. Falls back to the first `<br>` or `blockElem` itself for empty
 * blocks.
 */
function getFirstLineRect(blockElem: HTMLElement): DOMRect | null {
	const doc = blockElem.ownerDocument;
	const walker = doc.createTreeWalker(blockElem, NodeFilter.SHOW_TEXT);
	let textNode = walker.nextNode();
	while (textNode !== null) {
		if ((textNode.textContent?.length ?? 0) > 0) {
			const range = doc.createRange();
			range.setStart(textNode, 0);
			range.collapse(true);
			const rect = range.getClientRects()[0] ?? range.getBoundingClientRect();
			if (rect.height > 0) return rect;
		}
		textNode = walker.nextNode();
	}

	const firstBr = blockElem.querySelector("br");
	const fallbackElem = firstBr ?? blockElem;
	const rect = fallbackElem.getBoundingClientRect();
	return rect.height > 0 ? rect : null;
}

/**
 * Resolves the bounding rect of the current browser caret.
 *
 * What: Returns the visual `DOMRect` of the active collapsed DOM selection.
 * Why: Needed to compare the caret's vertical position against the first line.
 * How: Reads `range.getClientRects()[0]`. When browsers return a zero-rect on
 * empty elements (e.g. `<p><br></p>`), falls back to the child node at
 * `startOffset` or the container element itself.
 */
function getCaretRect(): DOMRect | null {
	if (typeof window === "undefined") return null;
	const domSelection = window.getSelection();
	if (!domSelection || domSelection.rangeCount === 0) return null;

	const range = domSelection.getRangeAt(0);
	const rect = range.getClientRects()[0] ?? range.getBoundingClientRect();
	if (rect.height > 0 || rect.top !== 0 || rect.bottom !== 0) {
		return rect;
	}

	if (range.startContainer instanceof Element) {
		const targetNode =
			range.startContainer.childNodes[range.startOffset] ??
			range.startContainer;
		if (targetNode instanceof Element) {
			const elemRect = targetNode.getBoundingClientRect();
			if (elemRect.height > 0) return elemRect;
		}
	}

	return null;
}

/**
 * Determines whether the collapsed selection currently sits on the first line
 * of the editor.
 *
 * What: Combines fast Lexical structure checks with DOM visual-line geometry.
 * Why: Handles both multi-block documents, nested lists, `<br>` breaks, and
 * soft-wrapped paragraphs accurately in browsers, while still working cleanly
 * in headless tests.
 * How: Verifies the anchor is inside the root's first child, then compares the
 * caret's `top` coordinate against the first visual line's box when layout
 * measurements are available; otherwise falls back to `$isOnFirstLogicalLine`.
 */
function $isOnFirstEditorLine(
	editor: LexicalEditor,
	selection: RangeSelection,
): boolean {
	const root = $getRoot();
	const firstChild = root.getFirstChild();
	if (firstChild === null) return false;

	const anchorNode = selection.anchor.getNode();
	if (anchorNode === root) {
		return selection.anchor.offset === 0;
	}

	const topBlock = $getTopLevelBlock(anchorNode);
	if (topBlock !== firstChild) return false;

	if (!editor._headless) {
		const firstChildDom = editor.getElementByKey(firstChild.getKey());
		if (firstChildDom instanceof HTMLElement) {
			const firstLineRect = getFirstLineRect(firstChildDom);
			const caretRect = getCaretRect();
			if (firstLineRect !== null && caretRect !== null) {
				// Any caret on line 1 has its top well above 80% of line 1's height;
				// line 2 starts at or below line 1's bottom even with tight line-height.
				return caretRect.top < firstLineRect.top + firstLineRect.height * 0.8;
			}
		}
	}

	return $isOnFirstLogicalLine(firstChild, selection);
}

/**
 * Registers the `ArrowUp` title-navigation command on a Lexical editor.
 *
 * What: Binds `KEY_ARROW_UP_COMMAND` to focus the title input from line 1.
 * Why: Exported separately from the React component so it can be unit-tested
 * directly with `createHeadlessEditor`.
 * How: Uses `COMMAND_PRIORITY_EDITOR` so higher-priority handlers (slash menu,
 * `BlockExitPlugin`, code/table navigation) always get first refusal.
 */
export function registerTitleNavigation(
	editor: LexicalEditor,
	onFocusTitle: () => boolean,
): () => void {
	return editor.registerCommand(
		KEY_ARROW_UP_COMMAND,
		(event: KeyboardEvent) => {
			if (
				!editor.isEditable() ||
				event.shiftKey ||
				event.altKey ||
				event.ctrlKey ||
				event.metaKey ||
				hasOpenOverlay()
			) {
				return false;
			}

			const selection = $getSelection();
			if (!$isRangeSelection(selection) || !selection.isCollapsed()) {
				return false;
			}

			if (!$isOnFirstEditorLine(editor, selection)) {
				return false;
			}

			if (onFocusTitle()) {
				event.preventDefault();
				return true;
			}

			return false;
		},
		COMMAND_PRIORITY_EDITOR,
	);
}

/**
 * React plugin that connects `ArrowUp` on the editor's first line to the page
 * title input.
 */
export default function TitleNavigationPlugin({
	onFocusTitle,
}: TitleNavigationPluginProps) {
	const [editor] = useLexicalComposerContext();

	useEffect(() => {
		if (!onFocusTitle) return;
		return registerTitleNavigation(editor, onFocusTitle);
	}, [editor, onFocusTitle]);

	return null;
}
