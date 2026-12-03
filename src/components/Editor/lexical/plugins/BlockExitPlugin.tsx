import { $isCodeNode, type CodeNode } from "@lexical/code-core";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { mergeRegister } from "@lexical/utils";
import {
	$createParagraphNode,
	$getRoot,
	$getSelection,
	$isElementNode,
	$isNodeSelection,
	$isRangeSelection,
	COMMAND_PRIORITY_HIGH,
	type ElementNode,
	KEY_ARROW_DOWN_COMMAND,
	KEY_ARROW_UP_COMMAND,
	KEY_ENTER_COMMAND,
	type LexicalEditor,
	type LexicalNode,
	type RangeSelection,
} from "lexical";
import { useEffect } from "react";

// Blocks where Enter stays inside and Lexical does not create a following
// paragraph. Code is special: registerCodeIndentation also swallows ArrowUp
// on the first character and ArrowDown on the last.
const TERMINAL_BLOCK_TYPES = new Set([
	"code",
	"table",
	"layout-container",
	"collapsible-container",
	"excalidraw",
	"mermaid",
	"embed",
]);

function $rootChild(node: LexicalNode): LexicalNode | null {
	const root = $getRoot();
	let current: LexicalNode | null = node;
	while (current !== null && current.getParent() !== root) {
		current = current.getParent();
	}
	return current;
}

function $codeNodeFromSelection(selection: RangeSelection): CodeNode | null {
	const anchorNode = selection.anchor.getNode();
	if ($isCodeNode(anchorNode)) return anchorNode;
	const parent = anchorNode.getParent();
	return $isCodeNode(parent) ? parent : null;
}

function $isCollapsedAtStart(
	block: ElementNode,
	selection: RangeSelection,
): boolean {
	if (!selection.isCollapsed() || selection.anchor.offset !== 0) return false;
	const anchorNode = selection.anchor.getNode();
	if (anchorNode === block) return true;
	const first = block.getFirstDescendant();
	return first !== null && anchorNode === first;
}

function $isCollapsedAtEnd(
	block: ElementNode,
	selection: RangeSelection,
): boolean {
	if (!selection.isCollapsed()) return false;
	const anchor = selection.anchor;
	const anchorNode = anchor.getNode();
	if (anchorNode === block) {
		return anchor.offset === block.getChildrenSize();
	}
	const last = block.getLastDescendant();
	return (
		last !== null &&
		anchorNode === last &&
		anchor.offset === last.getTextContentSize()
	);
}

function $exitAfter(block: LexicalNode) {
	const next = block.getNextSibling();
	if (next !== null) {
		next.selectStart();
		return;
	}
	const paragraph = $createParagraphNode();
	block.insertAfter(paragraph);
	paragraph.select();
}

function $exitBefore(block: LexicalNode) {
	const previous = block.getPreviousSibling();
	if (previous !== null) {
		previous.selectEnd();
		return;
	}
	const paragraph = $createParagraphNode();
	block.insertBefore(paragraph);
	paragraph.select();
}

function $handleArrowDown(
	editor: LexicalEditor,
	event: KeyboardEvent,
): boolean {
	if (!editor.isEditable() || event.shiftKey || event.altKey) return false;
	const selection = $getSelection();
	if ($isNodeSelection(selection)) {
		const node = selection.getNodes()[0];
		if (node === undefined || node.isInline()) return false;
		const top = $rootChild(node);
		if (top === null || top.getNextSibling() !== null) return false;
		event.preventDefault();
		$exitAfter(top);
		return true;
	}
	if (!$isRangeSelection(selection)) return false;

	const code = $codeNodeFromSelection(selection);
	if (code !== null && $isCollapsedAtEnd(code, selection)) {
		event.preventDefault();
		$exitAfter(code);
		return true;
	}

	const anchorNode = selection.anchor.getNode();
	const top = $rootChild(anchorNode);
	if (
		!$isElementNode(top) ||
		!TERMINAL_BLOCK_TYPES.has(top.getType()) ||
		top.getNextSibling() !== null ||
		!$isCollapsedAtEnd(top, selection)
	) {
		return false;
	}
	event.preventDefault();
	$exitAfter(top);
	return true;
}

function $handleArrowUp(editor: LexicalEditor, event: KeyboardEvent): boolean {
	if (!editor.isEditable() || event.shiftKey || event.altKey) return false;
	const selection = $getSelection();
	if ($isNodeSelection(selection)) {
		const node = selection.getNodes()[0];
		if (node === undefined || node.isInline()) return false;
		const top = $rootChild(node);
		if (top === null || top.getPreviousSibling() !== null) return false;
		event.preventDefault();
		$exitBefore(top);
		return true;
	}
	if (!$isRangeSelection(selection)) return false;

	const code = $codeNodeFromSelection(selection);
	if (code !== null && $isCollapsedAtStart(code, selection)) {
		event.preventDefault();
		$exitBefore(code);
		return true;
	}

	const anchorNode = selection.anchor.getNode();
	const top = $rootChild(anchorNode);
	if (
		!$isElementNode(top) ||
		!TERMINAL_BLOCK_TYPES.has(top.getType()) ||
		top.getPreviousSibling() !== null ||
		!$isCollapsedAtStart(top, selection)
	) {
		return false;
	}
	event.preventDefault();
	$exitBefore(top);
	return true;
}

function $handleEnter(
	editor: LexicalEditor,
	event: KeyboardEvent | null,
): boolean {
	if (
		event === null ||
		!editor.isEditable() ||
		event.shiftKey ||
		event.altKey
	) {
		return false;
	}
	const selection = $getSelection();
	if ($isNodeSelection(selection)) {
		const node = selection.getNodes()[0];
		if (node === undefined || node.isInline()) return false;
		const top = $rootChild(node) ?? node;
		event.preventDefault();
		$exitAfter(top);
		return true;
	}
	if (!(event.ctrlKey || event.metaKey) || !$isRangeSelection(selection)) {
		return false;
	}
	const code = $codeNodeFromSelection(selection);
	if (code === null) return false;
	event.preventDefault();
	$exitAfter(code);
	return true;
}

function $focusBelowLastBlock() {
	const root = $getRoot();
	const last = root.getLastChild();
	if (last === null) return;
	if (TERMINAL_BLOCK_TYPES.has(last.getType())) {
		$exitAfter(last);
		return;
	}
	last.selectEnd();
}

export function registerBlockExit(editor: LexicalEditor): () => void {
	const unregisterCommands = mergeRegister(
		editor.registerCommand(
			KEY_ARROW_DOWN_COMMAND,
			(event) => $handleArrowDown(editor, event),
			COMMAND_PRIORITY_HIGH,
		),
		editor.registerCommand(
			KEY_ARROW_UP_COMMAND,
			(event) => $handleArrowUp(editor, event),
			COMMAND_PRIORITY_HIGH,
		),
		editor.registerCommand(
			KEY_ENTER_COMMAND,
			(event) => $handleEnter(editor, event),
			COMMAND_PRIORITY_HIGH,
		),
	);
	if (editor._headless) return unregisterCommands;

	return mergeRegister(
		unregisterCommands,
		editor.registerRootListener((rootElement) => {
			if (rootElement === null) return;
			const scroller = rootElement.closest(".lexical-editor-scroller");
			if (!(scroller instanceof HTMLElement)) return;
			const anchor = rootElement.parentElement;
			const onMouseDown = (event: MouseEvent) => {
				if (!editor.isEditable() || event.button !== 0) return;
				if (!(event.target instanceof Element)) return;
				if (event.target !== scroller && event.target !== anchor) return;
				const lastChild = rootElement.lastElementChild;
				if (lastChild === null) return;
				if (event.clientY <= lastChild.getBoundingClientRect().bottom) {
					return;
				}
				event.preventDefault();
				editor.update($focusBelowLastBlock);
			};
			scroller.addEventListener("mousedown", onMouseDown);
			return () => scroller.removeEventListener("mousedown", onMouseDown);
		}),
	);
}

export default function BlockExitPlugin() {
	const [editor] = useLexicalComposerContext();
	useEffect(() => registerBlockExit(editor), [editor]);
	return null;
}
