import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext"
import {
	$createRangeSelection,
	$getNearestNodeFromDOMNode,
	$getNodeByKey,
	$getRoot,
	$getSelection,
	$isElementNode,
	$isRangeSelection,
	$isTextNode,
	$setSelection,
	type LexicalEditor,
	type LexicalNode,
} from "lexical"
import { useEffect, useLayoutEffect, useRef } from "react"

type SavedPoint = {
	key: string
	offset: number
	type: "text" | "element"
}

type SavedSelection = {
	anchor: SavedPoint
	focus: SavedPoint
}

type ScrollTarget =
	| { kind: "element"; element: HTMLElement }
	| { kind: "window" }

type CaretHit = {
	node: Node
	offset: number
}

const TOOLBAR_SELECTOR = "[data-editor-toolbar]"
const MAIN_CONTENT_ID = "main-content"
const TOP_PROBE_INSET_PX = 8
const TOP_PROBE_STEP_PX = 12
const LINE_TOP_TOLERANCE_PX = 3

/**
 * Determines which scroll container is currently active for the page editor.
 *
 * Desktop (`>= lg`) locks `#focus-layout` to the viewport and scrolls `#main-content`;
 * mobile lets the document grow and scrolls `window`. Checking computed `overflowY`
 * avoids duplicating Tailwind breakpoints in JS.
 */
function getActiveScrollTarget(): ScrollTarget {
	const main = document.getElementById(MAIN_CONTENT_ID)
	if (main) {
		const overflowY = window.getComputedStyle(main).overflowY
		if (overflowY === "auto" || overflowY === "scroll") {
			return { kind: "element", element: main }
		}
	}
	return { kind: "window" }
}

/**
 * Reads the vertical scroll offset of the active scroll container.
 */
function getScrollTop(target: ScrollTarget): number {
	return target.kind === "element" ? target.element.scrollTop : window.scrollY
}

/**
 * Sets the vertical scroll offset immediately without smooth animation.
 *
 * `index.html` sets `scroll-behavior: smooth` on `<html>`, so `window.scrollTo`
 * must pass `behavior: "instant"` to avoid visible scroll animations on mode switch.
 */
function setScrollTopInstant(target: ScrollTarget, top: number): void {
	const clamped = Math.max(0, top)
	if (target.kind === "element") {
		target.element.scrollTop = clamped
	} else {
		window.scrollTo({ top: clamped, behavior: "instant" })
	}
}

/**
 * Returns the toolbar element rendered above the editor, if present.
 */
function getToolbarElement(): HTMLElement | null {
	return document.querySelector<HTMLElement>(TOOLBAR_SELECTOR)
}

/**
 * Computes the visible vertical bounds of the editable viewport, excluding
 * sticky chrome (page header and sticky editor toolbar) above the content.
 */
function getVisibleViewportBounds(
	target: ScrollTarget,
	toolbarEl: HTMLElement | null,
): { top: number; bottom: number } {
	let top = 0
	let bottom = window.innerHeight

	if (target.kind === "element") {
		const rect = target.element.getBoundingClientRect()
		top = rect.top
		bottom = rect.bottom
	}

	if (toolbarEl) {
		const toolbarRect = toolbarEl.getBoundingClientRect()
		if (toolbarRect.bottom > top && toolbarRect.top < bottom) {
			top = Math.max(top, toolbarRect.bottom)
		}
	}

	return { top, bottom }
}

/**
 * Clamps a saved Lexical point offset to the current node's valid bounds so
 * restoring a selection after minor read-only mutations (e.g. checklist toggles)
 * never throws an out-of-range error.
 */
function clampPointOffset(
	node: LexicalNode,
	offset: number,
	type: "text" | "element",
): number {
	if (type === "text" && $isTextNode(node)) {
		return Math.max(0, Math.min(offset, node.getTextContentSize()))
	}
	if (type === "element" && $isElementNode(node)) {
		return Math.max(0, Math.min(offset, node.getChildrenSize()))
	}
	return 0
}

/**
 * Measures the screen rect of a previously saved selection point so we can
 * decide whether the user is still looking at their last edit position.
 */
function getSavedSelectionRect(
	editor: LexicalEditor,
	saved: SavedSelection,
): DOMRect | null {
	const domElem = editor.getElementByKey(saved.focus.key)
	if (!domElem) return null

	if (saved.focus.type === "text") {
		const textNode =
			domElem.firstChild?.nodeType === Node.TEXT_NODE
				? domElem.firstChild
				: null
		if (textNode && textNode.textContent !== null) {
			const range = document.createRange()
			const safeOffset = Math.max(
				0,
				Math.min(saved.focus.offset, textNode.textContent.length),
			)
			range.setStart(textNode, safeOffset)
			range.setEnd(textNode, safeOffset)
			const rect = range.getBoundingClientRect()
			if (rect.height > 0 || rect.top !== 0 || rect.bottom !== 0) {
				return rect
			}
		}
	}

	const elemRect = domElem.getBoundingClientRect()
	return elemRect.height > 0 || elemRect.width > 0 ? elemRect : null
}

/**
 * Checks whether the saved selection lies inside the currently visible viewport.
 */
function isSavedSelectionVisible(
	editor: LexicalEditor,
	saved: SavedSelection,
	visibleBounds: { top: number; bottom: number },
): boolean {
	const rect = getSavedSelectionRect(editor, saved)
	if (!rect) return false
	return rect.bottom > visibleBounds.top && rect.top < visibleBounds.bottom
}

/**
 * Restores a previously recorded Lexical RangeSelection if both anchor and focus
 * nodes still exist in the editor state. Must be called inside `editor.update`.
 */
function $restoreSavedSelection(saved: SavedSelection): boolean {
	const anchorNode = $getNodeByKey(saved.anchor.key)
	const focusNode = $getNodeByKey(saved.focus.key)
	if (!anchorNode || !focusNode) return false

	const selection = $createRangeSelection()
	selection.anchor.set(
		saved.anchor.key,
		clampPointOffset(anchorNode, saved.anchor.offset, saved.anchor.type),
		saved.anchor.type,
	)
	selection.focus.set(
		saved.focus.key,
		clampPointOffset(focusNode, saved.focus.offset, saved.focus.type),
		saved.focus.type,
	)
	selection.dirty = true
	$setSelection(selection)
	return true
}

/**
 * Cross-browser caret hit-testing at viewport coordinates `(x, y)`.
 *
 * Uses the standard `caretPositionFromPoint` first and falls back to
 * WebKit/Blink's `caretRangeFromPoint`.
 */
function getCaretHitFromPoint(x: number, y: number): CaretHit | null {
	const doc = document as Document & {
		caretPositionFromPoint?: (
			x: number,
			y: number,
		) => { offsetNode: Node; offset: number } | null
		caretRangeFromPoint?: (x: number, y: number) => Range | null
	}

	if (typeof doc.caretPositionFromPoint === "function") {
		const pos = doc.caretPositionFromPoint(x, y)
		if (pos?.offsetNode) {
			return { node: pos.offsetNode, offset: pos.offset }
		}
	}

	if (typeof doc.caretRangeFromPoint === "function") {
		const range = doc.caretRangeFromPoint(x, y)
		if (range?.startContainer) {
			return { node: range.startContainer, offset: range.startOffset }
		}
	}

	return null
}

/**
 * Measures the bounding rect of a single character at `index` inside a DOM Text node.
 *
 * Measuring a 1-character range `[index, index + 1]` avoids caret-affinity ambiguity
 * at soft line wraps, where a collapsed range can report the previous line's rect.
 */
function getCharRect(textNode: Text, index: number): DOMRect | null {
	const len = textNode.length
	if (len === 0) return null
	const start = Math.max(0, Math.min(index, len - 1))
	const range = document.createRange()
	range.setStart(textNode, start)
	range.setEnd(textNode, start + 1)
	const rect = range.getBoundingClientRect()
	return rect.height > 0 ? rect : null
}

/**
 * Walks backwards within a DOM Text node from `offset` to the first character on
 * the same visual line, ensuring the caret lands at the start of the visible line.
 */
function findVisualLineStartOffset(
	textNode: Text,
	offset: number,
	visibleTop: number,
): number {
	const len = textNode.length
	if (len === 0) return 0

	const clamped = Math.max(0, Math.min(offset, len - 1))
	const baseRect = getCharRect(textNode, clamped)
	if (!baseRect) return clamped

	let lineStart = clamped
	while (lineStart > 0) {
		const prevRect = getCharRect(textNode, lineStart - 1)
		if (!prevRect) break
		if (
			Math.abs(prevRect.top - baseRect.top) > LINE_TOP_TOLERANCE_PX ||
			prevRect.top < visibleTop
		) {
			break
		}
		lineStart -= 1
	}

	return lineStart
}

/**
 * Checks whether a caret hit inside a DOM Text node lies fully within the visible
 * vertical viewport bounds.
 */
function isHitVisible(
	hit: CaretHit,
	visibleBounds: { top: number; bottom: number },
): boolean {
	if (hit.node.nodeType === Node.TEXT_NODE) {
		const textNode = hit.node as Text
		const rect = getCharRect(textNode, hit.offset)
		if (rect) {
			return rect.top >= visibleBounds.top && rect.bottom <= visibleBounds.bottom
		}
	}
	const elem =
		hit.node.nodeType === Node.ELEMENT_NODE
			? (hit.node as Element)
			: hit.node.parentElement
	if (!elem) return false
	const rect = elem.getBoundingClientRect()
	return rect.bottom > visibleBounds.top && rect.top < visibleBounds.bottom
}

/**
 * Places the Lexical caret at the start of the first visible line at the top of
 * the viewport.
 *
 * Strategy:
 * 1. If the page is not scrolled (`scrollTop <= 1`), place the caret at the very
 *    beginning of the document (`root.selectStart()`).
 * 2. Otherwise, find the first top-level block intersecting the visible viewport:
 *    - If its top edge is already inside the viewport (`rect.top >= visibleBounds.top`),
 *      selecting its start guarantees the caret is at the start of the top visible line.
 *    - If it extends above the viewport (e.g. a long paragraph or list), probe downward
 *      from `visibleBounds.top` along the left text edge and walk back to the start of
 *      the first fully visible visual line.
 * 3. Fallback: select the start of the first top-level block whose top edge is inside
 *    the viewport, or handle decorator nodes (images/embeds) via `selectNext`/`selectPrevious`.
 *
 * Must be called inside `editor.update`.
 */
function $selectAtViewportTop(
	editor: LexicalEditor,
	rootElement: HTMLElement,
	visibleBounds: { top: number; bottom: number },
	scrollTop: number,
): void {
	const root = $getRoot()

	if (scrollTop <= 1) {
		const selection = root.selectStart()
		selection.dirty = true
		return
	}

	const children = root.getChildren()
	let firstIntersectingNode: LexicalNode | null = null
	let firstIntersectingRect: DOMRect | null = null
	let firstFullyInTopNode: LexicalNode | null = null

	for (const child of children) {
		const elem = editor.getElementByKey(child.getKey())
		if (!elem) continue
		const rect = elem.getBoundingClientRect()
		if (rect.bottom <= visibleBounds.top + 4) continue

		if (!firstIntersectingNode && rect.top < visibleBounds.bottom) {
			firstIntersectingNode = child
			firstIntersectingRect = rect
		}

		if (
			!firstFullyInTopNode &&
			rect.top >= visibleBounds.top &&
			rect.top < visibleBounds.bottom
		) {
			firstFullyInTopNode = child
			break
		}
	}

	// Case 1: The topmost visible block starts inside the viewport — its start is guaranteed visible.
	if (
		firstIntersectingNode &&
		firstIntersectingRect &&
		firstIntersectingRect.top >= visibleBounds.top &&
		$isElementNode(firstIntersectingNode)
	) {
		const selection = firstIntersectingNode.selectStart()
		selection.dirty = true
		return
	}

	// Case 2: The topmost visible block is clipped at the top — probe for the first fully visible line.
	const rootRect = rootElement.getBoundingClientRect()
	const paddingLeft =
		Number.parseFloat(window.getComputedStyle(rootElement).paddingLeft) || 0
	const probeLeft = Math.max(
		rootRect.left + paddingLeft + 2,
		firstIntersectingRect ? firstIntersectingRect.left + 2 : rootRect.left + 2,
	)
	const probeX = Math.max(
		rootRect.left + 1,
		Math.min(rootRect.right - 1, probeLeft),
	)

	const maxProbeY = Math.min(
		visibleBounds.bottom - TOP_PROBE_INSET_PX,
		firstIntersectingRect
			? firstIntersectingRect.bottom - 2
			: visibleBounds.bottom - TOP_PROBE_INSET_PX,
	)

	for (
		let probeY = visibleBounds.top + TOP_PROBE_INSET_PX;
		probeY <= maxProbeY;
		probeY += TOP_PROBE_STEP_PX
	) {
		const hit = getCaretHitFromPoint(probeX, probeY)
		if (!hit || !rootElement.contains(hit.node)) continue
		if (!isHitVisible(hit, visibleBounds)) continue

		const lexicalNode = $getNearestNodeFromDOMNode(hit.node)
		if ($isTextNode(lexicalNode) && hit.node.nodeType === Node.TEXT_NODE) {
			const lineStartOffset = findVisualLineStartOffset(
				hit.node as Text,
				hit.offset,
				visibleBounds.top,
			)
			const selection = $createRangeSelection()
			const safeOffset = Math.max(
				0,
				Math.min(lineStartOffset, lexicalNode.getTextContentSize()),
			)
			selection.anchor.set(lexicalNode.getKey(), safeOffset, "text")
			selection.focus.set(lexicalNode.getKey(), safeOffset, "text")
			selection.dirty = true
			$setSelection(selection)
			return
		}
	}

	// Case 3: Fallback to the first block whose top is inside the visible viewport.
	const fallbackNode = firstFullyInTopNode ?? firstIntersectingNode
	if (fallbackNode) {
		if ($isElementNode(fallbackNode)) {
			const selection = fallbackNode.selectStart()
			selection.dirty = true
			return
		}
		// Decorator nodes (images, embeds, Excalidraw, Mermaid) cannot hold a text caret.
		const nextSelection = fallbackNode.selectNext()
		if (nextSelection) {
			nextSelection.dirty = true
			return
		}
		const prevSelection = fallbackNode.selectPrevious()
		if (prevSelection) {
			prevSelection.dirty = true
			return
		}
	}

	const selection = root.selectStart()
	selection.dirty = true
}

type EditModeScrollPluginProps = {
	readOnly: boolean
}

/**
 * Preserves scroll position and manages caret placement when toggling between
 * read-only and edit mode.
 *
 * - Compensates for the sticky toolbar's height change before paint (`useLayoutEffect`)
 *   so visible text lines do not shift vertically on Edit/Save.
 * - Continuously records the last edit-mode selection so clicking Save (which blurs
 *   the editor before `onClick`) still remembers where the cursor was.
 * - On entering edit mode: restores the saved cursor if it is still visible in the
 *   viewport; otherwise places the caret at the start of the first visible line at
 *   the top of the viewport (or document start if unscrolled).
 * - Focuses the editor with `preventScroll: true` so the browser never jumps to the top.
 */
export default function EditModeScrollPlugin({
	readOnly,
}: EditModeScrollPluginProps) {
	const [editor] = useLexicalComposerContext()
	const readOnlyRef = useRef(readOnly)
	readOnlyRef.current = readOnly

	const prevLayoutReadOnlyRef = useRef(readOnly)
	const prevEffectReadOnlyRef = useRef(readOnly)
	const prevToolbarHeightRef = useRef<number | null>(null)
	const lastEditSelectionRef = useRef<SavedSelection | null>(null)
	const hasMountedRef = useRef(false)

	// Record the latest RangeSelection while editing so we never lose it on toolbar/button blur.
	useEffect(() => {
		return editor.registerUpdateListener(({ editorState }) => {
			if (readOnlyRef.current) return
			editorState.read(() => {
				const selection = $getSelection()
				if (!$isRangeSelection(selection)) return
				lastEditSelectionRef.current = {
					anchor: {
						key: selection.anchor.key,
						offset: selection.anchor.offset,
						type: selection.anchor.type,
					},
					focus: {
						key: selection.focus.key,
						offset: selection.focus.offset,
						type: selection.focus.type,
					},
				}
			})
		})
	}, [editor])

	// Compensate scrollTop for the toolbar height change before paint to prevent visual jumps.
	// When entering edit mode while the lazy toolbar chunk is still resolving, also
	// observe `[data-editor-toolbar]` until its height expands so cold `e` presses stay anchored.
	useLayoutEffect(() => {
		const toolbarEl = getToolbarElement()
		const nextHeight = toolbarEl?.getBoundingClientRect().height ?? 0

		if (prevToolbarHeightRef.current === null) {
			prevToolbarHeightRef.current = nextHeight
			prevLayoutReadOnlyRef.current = readOnly
			return
		}

		const applyHeightDelta = (measuredHeight: number): boolean => {
			const previousHeight = prevToolbarHeightRef.current ?? 0
			const heightDelta = measuredHeight - previousHeight
			if (Math.abs(heightDelta) <= 0.5) {
				return false
			}
			const scrollTarget = getActiveScrollTarget()
			const currentScrollTop = getScrollTop(scrollTarget)
			if (currentScrollTop > 0) {
				setScrollTopInstant(scrollTarget, currentScrollTop + heightDelta)
			}
			prevToolbarHeightRef.current = measuredHeight
			return true
		}

		if (prevLayoutReadOnlyRef.current !== readOnly) {
			const compensated = applyHeightDelta(nextHeight)
			prevLayoutReadOnlyRef.current = readOnly

			if (
				!readOnly &&
				!compensated &&
				toolbarEl &&
				typeof ResizeObserver !== "undefined"
			) {
				const observer = new ResizeObserver(() => {
					const expandedHeight =
						getToolbarElement()?.getBoundingClientRect().height ?? 0
					if (applyHeightDelta(expandedHeight)) {
						observer.disconnect()
					}
				})
				observer.observe(toolbarEl)
				return () => {
					observer.disconnect()
				}
			}
		}
	}, [readOnly])

	// Place selection and focus without scrolling once ContentEditable is actually editable in the DOM.
	useEffect(() => {
		const wasReadOnly = prevEffectReadOnlyRef.current
		prevEffectReadOnlyRef.current = readOnly

		// Initial mount directly in edit mode (e.g. `?edit` URL param): autofocus without scrolling.
		if (!hasMountedRef.current) {
			hasMountedRef.current = true
			if (!readOnly) {
				const frameId = requestAnimationFrame(() => {
					editor.getRootElement()?.focus({ preventScroll: true })
				})
				return () => cancelAnimationFrame(frameId)
			}
			return
		}

		if (!wasReadOnly || readOnly) return

		let frameId = 0
		let restoreFrameId = 0
		let attempts = 0
		const maxAttempts = 5

		/**
		 * `ContentEditable` updates its DOM `contentEditable` attribute asynchronously via React
		 * state when `EditablePlugin` calls `editor.setEditable(true)`. Waiting until
		 * `rootElement.isContentEditable` is true ensures `focus({ preventScroll: true })` actually
		 * takes focus and Lexical reconciles the DOM caret.
		 */
		const applyFocusAndSelection = () => {
			if (readOnlyRef.current) return
			const rootElement = editor.getRootElement()
			if (!rootElement) return

			if (!rootElement.isContentEditable) {
				if (attempts < maxAttempts) {
					attempts += 1
					frameId = requestAnimationFrame(applyFocusAndSelection)
				}
				return
			}

			const scrollTarget = getActiveScrollTarget()
			const preservedScrollTop = getScrollTop(scrollTarget)
			const visibleBounds = getVisibleViewportBounds(
				scrollTarget,
				getToolbarElement(),
			)

			// Focus first with preventScroll so the discrete update immediately reconciles DOM selection.
			rootElement.focus({ preventScroll: true })

			const saved = lastEditSelectionRef.current
			const shouldRestoreSaved =
				saved !== null && isSavedSelectionVisible(editor, saved, visibleBounds)

			editor.update(
				() => {
					if (shouldRestoreSaved && saved && $restoreSavedSelection(saved)) {
						return
					}
					$selectAtViewportTop(
						editor,
						rootElement,
						visibleBounds,
						preservedScrollTop,
					)
				},
				{ discrete: true },
			)

			// Guard against any browser scroll adjustment triggered by DOM selection changes.
			if (Math.abs(getScrollTop(scrollTarget) - preservedScrollTop) > 1) {
				setScrollTopInstant(scrollTarget, preservedScrollTop)
			}

			restoreFrameId = requestAnimationFrame(() => {
				if (Math.abs(getScrollTop(scrollTarget) - preservedScrollTop) > 1) {
					setScrollTopInstant(scrollTarget, preservedScrollTop)
				}
			})
		}

		frameId = requestAnimationFrame(applyFocusAndSelection)

		return () => {
			cancelAnimationFrame(frameId)
			cancelAnimationFrame(restoreFrameId)
		}
	}, [editor, readOnly])

	return null
}
