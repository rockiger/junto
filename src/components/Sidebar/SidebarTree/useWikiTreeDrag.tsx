import { useRef } from "react";
import type { DropItem, Key } from "@react-types/shared";
import {
	DropIndicator,
	isTextDropItem,
	useDragAndDrop,
	type DragAndDropHooks,
} from "react-aria-components";
import type { IFile } from "types/app-state";

import {
	getDraggingPageId,
	PAGE_DRAG_TYPE,
	setDraggingPageId,
} from "./pageDrag";
import type { WikiTreeNode } from "./SidebarTree-types";
import {
	resolveDropDestination,
	type PageDrop,
	type PageDropPosition,
} from "lib/pages/movePagePlan";

type UseWikiTreeDragArgs = {
	enabled: boolean;
	files: IFile[];
	rootPageIds: ReadonlySet<string>;
	/** When set, only this page can be dragged. The move dialog uses that. */
	dragPageId?: string;
	onPageDrop?: (drop: PageDrop) => void;
};

let lastEmit = "";
let lastEmitAt = 0;

/**
 * Drag and drop for a wiki tree.
 * A drop inside the same tree uses onMove. A drop from the other sidebar tree
 * uses onItemDrop and onInsert. Both can fire for one gesture, so identical
 * drops within a short window are emitted once.
 */
export function useWikiTreeDrag({
	enabled,
	files,
	rootPageIds,
	dragPageId,
	onPageDrop,
}: UseWikiTreeDragArgs): DragAndDropHooks<WikiTreeNode> | undefined {
	const filesRef = useRef(files);
	const rootPageIdsRef = useRef(rootPageIds);
	const dragPageIdRef = useRef(dragPageId);
	const onPageDropRef = useRef(onPageDrop);
	filesRef.current = files;
	rootPageIdsRef.current = rootPageIds;
	dragPageIdRef.current = dragPageId;
	onPageDropRef.current = onPageDrop;

	const { dragAndDropHooks } = useDragAndDrop<WikiTreeNode>({
		isDisabled: !enabled,
		acceptedDragTypes: [PAGE_DRAG_TYPE],
		getAllowedDropOperations: () => ["move"],
		getItems(keys) {
			return [...keys].flatMap((key) => {
				const id = String(key);
				if (rootPageIdsRef.current.has(id)) {
					return [];
				}
				if (dragPageIdRef.current && id !== dragPageIdRef.current) {
					return [];
				}
				return [{ [PAGE_DRAG_TYPE]: id, "text/plain": id }];
			});
		},
		onDragStart(event) {
			setDraggingPageId(firstKey(event.keys));
		},
		onDragEnd() {
			setDraggingPageId(null);
		},
		getDropOperation(target, types) {
			if (!enabled || target.type !== "item") {
				return "cancel";
			}
			const movingPageId = dragPageIdRef.current ?? getDraggingPageId() ?? null;
			if (!movingPageId) {
				return types.has(PAGE_DRAG_TYPE) ? "move" : "cancel";
			}
			const plan = resolveDropDestination({
				movingPageId,
				targetPageId: String(target.key),
				dropPosition: target.dropPosition,
				rootPageIds: rootPageIdsRef.current,
				files: filesRef.current,
			});
			return plan.ok ? "move" : "cancel";
		},
		onMove(event) {
			const pageId = firstKey(event.keys);
			if (!pageId) {
				return;
			}
			emit({
				pageId,
				targetPageId: String(event.target.key),
				dropPosition: event.target.dropPosition,
			});
		},
		async onItemDrop(event) {
			if (event.target.dropPosition !== "on") {
				return;
			}
			const pageId = await readDraggedPageId(event.items);
			if (!pageId) {
				return;
			}
			emit({
				pageId,
				targetPageId: String(event.target.key),
				dropPosition: "on",
			});
		},
		async onInsert(event) {
			const dropPosition = event.target.dropPosition;
			if (dropPosition !== "before" && dropPosition !== "after") {
				return;
			}
			const pageId = await readDraggedPageId(event.items);
			if (!pageId) {
				return;
			}
			emit({
				pageId,
				targetPageId: String(event.target.key),
				dropPosition,
			});
		},
		renderDropIndicator(target) {
			return (
				<DropIndicator
					target={target}
					className={({ isDropTarget }) =>
						isDropTarget
							? "mx-2 h-0.5 rounded-full bg-accent outline-none"
							: "h-0 outline-none"
					}
				/>
			);
		},
	});

	return enabled ? dragAndDropHooks : undefined;

	function emit(drop: PageDrop) {
		if (!allows(drop.pageId, drop.targetPageId, drop.dropPosition)) {
			return;
		}
		const token = `${drop.pageId}|${drop.targetPageId}|${drop.dropPosition}`;
		const now = Date.now();
		if (token === lastEmit && now - lastEmitAt < 300) {
			return;
		}
		lastEmit = token;
		lastEmitAt = now;
		onPageDropRef.current?.(drop);
	}

	function allows(
		movingPageId: string,
		targetPageId: string,
		dropPosition: PageDropPosition,
	): boolean {
		return resolveDropDestination({
			movingPageId,
			targetPageId,
			dropPosition,
			rootPageIds: rootPageIdsRef.current,
			files: filesRef.current,
		}).ok;
	}
}

function firstKey(keys: Set<Key>): string | null {
	const value = keys.values().next().value;
	return value == null ? null : String(value);
}

async function readDraggedPageId(items: DropItem[]): Promise<string | null> {
	for (const item of items) {
		if (isTextDropItem(item) && item.types.has(PAGE_DRAG_TYPE)) {
			const id = await item.getText(PAGE_DRAG_TYPE);
			if (id) {
				return id;
			}
		}
	}
	return null;
}
