import { $createCodeNode, $isCodeNode } from "@lexical/code-core"
import {
	$isListNode,
	INSERT_ORDERED_LIST_COMMAND,
	INSERT_UNORDERED_LIST_COMMAND,
	REMOVE_LIST_COMMAND,
} from "@lexical/list"
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext"
import {
	$createHeadingNode,
	$createQuoteNode,
	$isHeadingNode,
	$isQuoteNode,
	type HeadingTagType,
} from "@lexical/rich-text"
import { $setBlocksType } from "@lexical/selection"
import { mergeRegister } from "@lexical/utils"
import {
	$createParagraphNode,
	$getSelection,
	$isRangeSelection,
	COMMAND_PRIORITY_CRITICAL,
	COMMAND_PRIORITY_HIGH,
	FORMAT_TEXT_COMMAND,
	INSERT_PARAGRAPH_COMMAND,
	KEY_DOWN_COMMAND,
	KEY_ENTER_COMMAND,
	type LexicalEditor,
} from "lexical"
import { useEffect } from "react"
import { OPEN_LINK_DIALOG_COMMAND } from "./editorCommands"
import {
	type EditorShortcut,
	isSaveEnter,
	matchEditorShortcut,
} from "./editorShortcuts"

/**
 * Binds the formatting shortcuts from the help dialog while the editor
 * can accept text. Returns true so Lexical does not also insert a character.
 */
export default function EditorShortcutsPlugin() {
	const [editor] = useLexicalComposerContext()

	useEffect(() => {
		// Set while Ctrl/Cmd+Enter is being handled, so a following
		// beforeinput cannot still insert a paragraph.
		let blockParagraph = false

		return mergeRegister(
			editor.registerCommand(
				KEY_DOWN_COMMAND,
				(event) => {
					if (!editor.isEditable()) return false
					// Swallow the key before Lexical's Enter handler. Do not
					// stop propagation: the page listener still saves and closes.
					if (isSaveEnter(event)) {
						blockParagraph = true
						event.preventDefault()
						return true
					}
					blockParagraph = false
					const shortcut = matchEditorShortcut(event)
					if (!shortcut) return false
					event.preventDefault()
					event.stopPropagation()
					applyEditorShortcut(editor, shortcut)
					return true
				},
				COMMAND_PRIORITY_HIGH,
			),
			editor.registerCommand(
				KEY_ENTER_COMMAND,
				(event) => {
					if (event == null || !isSaveEnter(event)) return false
					event.preventDefault()
					return true
				},
				COMMAND_PRIORITY_CRITICAL,
			),
			editor.registerCommand(
				INSERT_PARAGRAPH_COMMAND,
				() => {
					if (!blockParagraph) return false
					blockParagraph = false
					return true
				},
				COMMAND_PRIORITY_CRITICAL,
			),
		)
	}, [editor])

	return null
}

function applyEditorShortcut(editor: LexicalEditor, shortcut: EditorShortcut) {
	if (shortcut.kind === "link") {
		editor.dispatchCommand(OPEN_LINK_DIALOG_COMMAND, undefined)
		return
	}
	if (shortcut.kind === "strikethrough") {
		editor.dispatchCommand(FORMAT_TEXT_COMMAND, "strikethrough")
		return
	}
	if (shortcut.kind === "inline-code") {
		editor.dispatchCommand(FORMAT_TEXT_COMMAND, "code")
		return
	}
	if (shortcut.kind === "numbered-list" || shortcut.kind === "bullet-list") {
		const wanted = shortcut.kind === "numbered-list" ? "number" : "bullet"
		let current: string | null = null
		editor.getEditorState().read(() => {
			const element = $topLevelElement()
			if ($isListNode(element)) current = element.getListType()
		})
		editor.dispatchCommand(
			current === wanted
				? REMOVE_LIST_COMMAND
				: wanted === "number"
					? INSERT_ORDERED_LIST_COMMAND
					: INSERT_UNORDERED_LIST_COMMAND,
			undefined,
		)
		return
	}

	editor.update(() => {
		const selection = $getSelection()
		if (!$isRangeSelection(selection)) return
		const element = $topLevelElement()
		if (shortcut.kind === "heading") {
			const tag = `h${shortcut.level}` as HeadingTagType
			const active = $isHeadingNode(element) && element.getTag() === tag
			$setBlocksType(selection, () =>
				active ? $createParagraphNode() : $createHeadingNode(tag),
			)
			return
		}
		if (shortcut.kind === "quote") {
			$setBlocksType(selection, () =>
				$isQuoteNode(element) ? $createParagraphNode() : $createQuoteNode(),
			)
			return
		}
		$setBlocksType(selection, () =>
			$isCodeNode(element) ? $createParagraphNode() : $createCodeNode(),
		)
	})
}

function $topLevelElement() {
	const selection = $getSelection()
	if (!$isRangeSelection(selection)) return null
	const anchor = selection.anchor.getNode()
	if (anchor.getKey() === "root") return null
	return anchor.getTopLevelElement()
}
