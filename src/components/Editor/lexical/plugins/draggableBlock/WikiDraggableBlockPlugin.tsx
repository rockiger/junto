import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { eventFiles } from "@lexical/rich-text";
import {
	calculateZoomLevel,
	isHTMLElement,
	mergeRegister,
} from "@lexical/utils";
import {
	$getNearestNodeFromDOMNode,
	$getNodeByKey,
	$getSelection,
	$isParagraphNode,
	$onUpdate,
	BLUR_COMMAND,
	COMMAND_PRIORITY_HIGH,
	COMMAND_PRIORITY_LOW,
	DRAGOVER_COMMAND,
	DROP_COMMAND,
	IS_FIREFOX,
	type LexicalNode,
} from "lexical";
import {
	type DragEvent as ReactDragEvent,
	type ReactNode,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import { $isBlockWidthNode } from "../../nodes/BlockWidthNode";
import { $isCollapsibleContentNode } from "../../nodes/CollapsibleContentNode";
import {
	$getWikiBlockElement,
	$insertDraggedCheckListNode,
	$isCheckListItem,
	$isSameOrAncestor,
	DRAG_DATA_FORMAT,
	getCollapsedMarginsForElement,
	getWikiBlockElement,
} from "./checkListDragUtils";

const SPACE = 4;
const TARGET_LINE_HALF_HEIGHT = 2;
const TEXT_BOX_HORIZONTAL_PADDING = 28;

function setMenuPosition(
	targetElem: HTMLElement | null,
	floatingElem: HTMLElement,
	anchorElem: HTMLElement,
	zoomLevel: number,
) {
	if (!targetElem || !targetElem.isConnected) {
		floatingElem.style.display = "none";
		return;
	}

	// Reveal before measuring height so first-render centering uses the real menu height.
	floatingElem.style.display = "flex";
	const targetRect = targetElem.getBoundingClientRect();
	const targetStyle = window.getComputedStyle(targetElem);
	const floatingElemRect = floatingElem.getBoundingClientRect();
	const anchorElementRect = anchorElem.getBoundingClientRect();

	let targetCalculateHeight = Number.parseInt(targetStyle.lineHeight, 10);
	if (Number.isNaN(targetCalculateHeight)) {
		targetCalculateHeight = targetRect.bottom - targetRect.top;
	}

	const top =
		(targetRect.top +
			(targetCalculateHeight -
				(floatingElemRect.height || targetCalculateHeight)) /
				2 -
			anchorElementRect.top +
			anchorElem.scrollTop) /
		zoomLevel;

	floatingElem.style.opacity = "1";
	floatingElem.style.transform = `translate(${SPACE}px, ${top}px)`;
}

function setDragImage(
	dataTransfer: DataTransfer,
	draggableBlockElem: HTMLElement,
) {
	const { transform } = draggableBlockElem.style;
	draggableBlockElem.style.transform = "translateZ(0)";
	dataTransfer.setDragImage(draggableBlockElem, 0, 0);
	setTimeout(() => {
		draggableBlockElem.style.transform = transform;
	}, 0);
}

function setTargetLine(
	targetLineElem: HTMLElement,
	targetBlockElem: HTMLElement,
	mouseY: number,
	anchorElem: HTMLElement,
) {
	const {
		left: targetBlockElemLeft,
		top: targetBlockElemTop,
		width: targetBlockElemWidth,
		height: targetBlockElemHeight,
	} = targetBlockElem.getBoundingClientRect();
	const {
		left: anchorLeft,
		top: anchorTop,
		width: anchorWidth,
	} = anchorElem.getBoundingClientRect();
	const { marginTop, marginBottom } =
		getCollapsedMarginsForElement(targetBlockElem);

	let lineTop = targetBlockElemTop;
	if (mouseY >= targetBlockElemTop) {
		lineTop += targetBlockElemHeight + marginBottom / 2;
	} else {
		lineTop -= marginTop / 2;
	}

	const top =
		lineTop - anchorTop - TARGET_LINE_HALF_HEIGHT + anchorElem.scrollTop;
	const isInsideCollapsible =
		targetBlockElem.closest(".lexical-collapsible-content") !== null;
	const left = isInsideCollapsible
		? targetBlockElemLeft - anchorLeft
		: TEXT_BOX_HORIZONTAL_PADDING - SPACE;
	const width = isInsideCollapsible
		? targetBlockElemWidth
		: anchorWidth - (TEXT_BOX_HORIZONTAL_PADDING - SPACE) * 2;

	targetLineElem.style.transform = `translate(${left}px, ${top}px)`;
	targetLineElem.style.width = `${width}px`;
	targetLineElem.style.opacity = "0.4";
}

function hideTargetLine(targetLineElem: HTMLElement | null) {
	if (!targetLineElem) return;
	targetLineElem.style.opacity = "0";
	targetLineElem.style.transform = "translate(-10000px, -10000px)";
}

export interface WikiDraggableBlockPluginProps {
	anchorElem: HTMLElement;
	/** Optional block element to anchor the menu to when no block is hovered (e.g. onboarding hint). */
	fallbackBlockElem?: HTMLElement | null;
	isOnMenu: (element: HTMLElement) => boolean;
	/** Prevents mousemove/mouseleave from moving or hiding the menu while an overlay is open. */
	lockMenu?: boolean;
	menuComponent: ReactNode;
	menuRef: React.RefObject<HTMLElement | null>;
	onElementChanged?: (element: HTMLElement | null) => void;
	targetLineComponent: ReactNode;
	targetLineRef: React.RefObject<HTMLElement | null>;
}

export function WikiDraggableBlockPlugin({
	anchorElem,
	fallbackBlockElem = null,
	isOnMenu,
	lockMenu = false,
	menuComponent,
	menuRef,
	onElementChanged,
	targetLineComponent,
	targetLineRef,
}: WikiDraggableBlockPluginProps) {
	const [editor] = useLexicalComposerContext();
	const scrollerElem = anchorElem.parentElement;
	const isDraggingBlockRef = useRef(false);
	const draggedNodeKeyRef = useRef<string | null>(null);
	const [isEditable, setIsEditable] = useState(() => editor.isEditable());
	const [draggableBlockElem, setDraggableBlockElemState] =
		useState<HTMLElement | null>(null);

	useEffect(() => {
		setIsEditable(editor.isEditable());
		return editor.registerEditableListener((editable) => {
			setIsEditable(editable);
		});
	}, [editor]);

	const draggableBlockElemRef = useRef<HTMLElement | null>(null);

	const setDraggableBlockElem = useCallback(
		(elem: HTMLElement | null) => {
			if (draggableBlockElemRef.current === elem) {
				return;
			}
			draggableBlockElemRef.current = elem;
			setDraggableBlockElemState(elem);
			onElementChanged?.(elem);
		},
		[onElementChanged],
	);

	useEffect(() => {
		let rafId: number | null = null;
		let pendingEvent: MouseEvent | null = null;

		function processMouseMove(event: MouseEvent) {
			if (lockMenu) return;
			const target = event.target;
			if (!isHTMLElement(target)) {
				setDraggableBlockElem(null);
				return;
			}
			if (isOnMenu(target)) return;

			setDraggableBlockElem(
				getWikiBlockElement(anchorElem, editor, event, null),
			);
		}

		function onMouseMove(event: MouseEvent) {
			if (lockMenu) return;
			pendingEvent = event;
			if (rafId !== null) return;
			rafId = requestAnimationFrame(() => {
				rafId = null;
				const nextEvent = pendingEvent;
				pendingEvent = null;
				if (nextEvent) {
					processMouseMove(nextEvent);
				}
			});
		}

		function onMouseLeave() {
			if (rafId !== null) {
				cancelAnimationFrame(rafId);
				rafId = null;
				pendingEvent = null;
			}
			if (lockMenu) return;
			setDraggableBlockElem(null);
		}

		if (scrollerElem != null) {
			scrollerElem.addEventListener("mousemove", onMouseMove, {
				passive: true,
			});
			scrollerElem.addEventListener("mouseleave", onMouseLeave);
		}

		return () => {
			if (rafId !== null) {
				cancelAnimationFrame(rafId);
			}
			if (scrollerElem != null) {
				scrollerElem.removeEventListener("mousemove", onMouseMove);
				scrollerElem.removeEventListener("mouseleave", onMouseLeave);
			}
		};
	}, [scrollerElem, anchorElem, editor, isOnMenu, lockMenu, setDraggableBlockElem]);

	useEffect(() => {
		if (!isEditable) return;
		const rootElement = editor.getRootElement();
		const zoomLevel = calculateZoomLevel(rootElement, true);
		const menuTargetElem = draggableBlockElem ?? fallbackBlockElem;
		if (menuRef.current) {
			setMenuPosition(menuTargetElem, menuRef.current, anchorElem, zoomLevel);
		}
	}, [
		anchorElem,
		draggableBlockElem,
		editor,
		fallbackBlockElem,
		isEditable,
		menuRef,
	]);

	useEffect(() => {
		function onDragover(event: DragEvent): boolean {
			if (!isDraggingBlockRef.current) return false;
			const [isFileTransfer] = eventFiles(event);
			if (isFileTransfer) return false;

			const { pageY, target } = event;
			if (!isHTMLElement(target)) return false;

			const targetBlockElem = getWikiBlockElement(
				anchorElem,
				editor,
				event,
				draggedNodeKeyRef.current,
				true,
			);
			const targetLineElem = targetLineRef.current;
			if (targetBlockElem === null || targetLineElem === null) return false;

			setTargetLine(
				targetLineElem,
				targetBlockElem,
				pageY / calculateZoomLevel(target),
				anchorElem,
			);
			event.preventDefault();
			return true;
		}

		function onDrop(event: DragEvent): boolean {
			if (!isDraggingBlockRef.current) return false;
			const [isFileTransfer] = eventFiles(event);
			if (isFileTransfer) return false;

			const { target, dataTransfer, pageY } = event;
			const dragData =
				dataTransfer != null ? dataTransfer.getData(DRAG_DATA_FORMAT) : "";
			if (!isHTMLElement(target)) return false;

			const draggedNode = $getNodeByKey(dragData);
			if (!draggedNode) return false;

			const targetBlockElem = $getWikiBlockElement(
				anchorElem,
				editor,
				event,
				draggedNodeKeyRef.current,
				true,
			);
			if (!targetBlockElem) return false;

			const targetNode = $getNearestNodeFromDOMNode(targetBlockElem);
			if (!targetNode) return false;
			if (
				targetNode === draggedNode ||
				$isSameOrAncestor(draggedNode, targetNode)
			) {
				if (IS_FIREFOX) editor.focus();
				return true;
			}

			const targetBlockElemTop = targetBlockElem.getBoundingClientRect().top;
			const isInsertAfter =
				pageY / calculateZoomLevel(target) >= targetBlockElemTop;

			const targetParent = targetNode.getParent();
			const droppingIntoCollapsible = $isCollapsibleContentNode(targetParent);
			const isLoneEmptyCollapsiblePlaceholder =
				droppingIntoCollapsible &&
				$isParagraphNode(targetNode) &&
				targetNode.isEmpty() &&
				targetParent.getChildrenSize() === 1;

			// BlockWidthNode-Hüllen beim Ablegen in ein <details> auspacken, weil
			// Blockbreiten nur für direkte Root-Blöcke gedacht sind.
			let nodeToInsert: LexicalNode = draggedNode;
			if (droppingIntoCollapsible && $isBlockWidthNode(draggedNode)) {
				const inner = draggedNode.getFirstChild();
				if (inner) {
					nodeToInsert = inner;
				}
			}

			if ($isCheckListItem(nodeToInsert)) {
				$insertDraggedCheckListNode(nodeToInsert, targetNode, isInsertAfter);
				if (isLoneEmptyCollapsiblePlaceholder) {
					targetNode.remove();
				}
			} else if ($isCheckListItem(targetNode)) {
				const listParent = targetNode.getParentOrThrow();
				if (isInsertAfter) {
					listParent.insertAfter(nodeToInsert);
				} else {
					listParent.insertBefore(nodeToInsert);
				}
			} else if (isLoneEmptyCollapsiblePlaceholder) {
				targetNode.replace(nodeToInsert);
			} else {
				if (isInsertAfter) {
					targetNode.insertAfter(nodeToInsert);
				} else {
					targetNode.insertBefore(nodeToInsert);
				}
			}

			if (
				nodeToInsert !== draggedNode &&
				$isBlockWidthNode(draggedNode) &&
				draggedNode.isEmpty()
			) {
				draggedNode.remove();
			}

			setDraggableBlockElem(null);

			if (IS_FIREFOX) {
				$onUpdate(() => {
					editor.focus();
				});
			}

			return true;
		}

		return mergeRegister(
			editor.registerCommand(
				DRAGOVER_COMMAND,
				(event) => onDragover(event),
				COMMAND_PRIORITY_LOW,
			),
			editor.registerCommand(
				DROP_COMMAND,
				(event) => {
					let handled = false;
					editor.update(() => {
						handled = onDrop(event);
					});
					return handled;
				},
				COMMAND_PRIORITY_HIGH,
			),
		);
	}, [anchorElem, editor, setDraggableBlockElem, targetLineRef]);

	useEffect(() => {
		if (!IS_FIREFOX || !editor._editable) return;

		return mergeRegister(
			editor.registerRootListener((rootElement) => {
				function onBlur(event: FocusEvent) {
					const relatedTarget = event.relatedTarget;
					if (isHTMLElement(relatedTarget) && isOnMenu(relatedTarget)) {
						rootElement?.focus({ preventScroll: true });
						editor.update(() => {
							const selection = $getSelection();
							if (selection !== null && !selection.dirty) {
								selection.dirty = true;
							}
						});
						event.stopImmediatePropagation();
					}
				}

				if (rootElement) {
					rootElement.addEventListener("blur", onBlur, true);
					return () => rootElement.removeEventListener("blur", onBlur, true);
				}
			}),
			editor.registerCommand(
				BLUR_COMMAND,
				() => {
					const rootElement = editor.getRootElement();
					const activeElement = document.activeElement;
					if (
						rootElement &&
						isHTMLElement(activeElement) &&
						isOnMenu(activeElement)
					) {
						rootElement.focus({ preventScroll: true });
						editor.update(() => {
							const selection = $getSelection();
							if (selection !== null && !selection.dirty) {
								selection.dirty = true;
							}
						});
						return true;
					}
					return false;
				},
				COMMAND_PRIORITY_HIGH,
			),
		);
	}, [editor, isOnMenu]);

	function onDragStart(event: ReactDragEvent<HTMLDivElement>) {
		const dataTransfer = event.dataTransfer;
		if (!dataTransfer || !draggableBlockElem) return;

		setDragImage(dataTransfer, draggableBlockElem);
		let nodeKey = "";
		editor.update(() => {
			const node = $getNearestNodeFromDOMNode(draggableBlockElem);
			if (node) nodeKey = node.getKey();
		});

		isDraggingBlockRef.current = true;
		draggedNodeKeyRef.current = nodeKey;
		dataTransfer.setData(DRAG_DATA_FORMAT, nodeKey);

		if (IS_FIREFOX) {
			const rootElement = editor.getRootElement();
			if (rootElement !== null && document.activeElement !== rootElement) {
				rootElement.focus({ preventScroll: true });
				editor.update(() => {
					const selection = $getSelection();
					if (selection !== null && !selection.dirty) {
						selection.dirty = true;
					}
				});
			}
		}
	}

	function onDragEnd() {
		isDraggingBlockRef.current = false;
		draggedNodeKeyRef.current = null;
		hideTargetLine(targetLineRef.current);
		if (IS_FIREFOX) editor.focus();
	}

	return createPortal(
		<>
			<div draggable onDragStart={onDragStart} onDragEnd={onDragEnd}>
				{isEditable ? menuComponent : null}
			</div>
			{targetLineComponent}
		</>,
		anchorElem,
	);
}
