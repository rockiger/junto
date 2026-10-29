import { useCallback, useMemo, useRef, useState } from "react";
import { moveErrorMessage, executePageMove } from "lib/pages/executePageMove";
import {
	resolveDropDestination,
	type PageDrop,
} from "lib/pages/movePagePlan";
import { useFileTree, useRootFolderId } from "lib/query/files-queries";

import { getExpandedAncestorPageIds } from "./SidebarTree-helper";
import type { WikiTreeNode } from "./SidebarTree-types";
import { WikiSidebarTree } from "./WikiSidebarTree";
import { listWikiSpaces, spaceForPage, spaceRootIds } from "./wikiSpaces";

type MovableWikiTreeProps = {
	items: WikiTreeNode[];
	routeExpandedKeys: Set<string>;
	"aria-label": string;
};

/**
 * Sidebar tree that reparents a page on drop. The cache updates before Drive
 * responds, and the destination stays expanded so the page is visible there.
 * Child pages travel with the page.
 */
export function MovableWikiTree({
	items,
	routeExpandedKeys,
	"aria-label": ariaLabel,
}: MovableWikiTreeProps) {
	const { data: files = [] } = useFileTree();
	const rootFolderId = useRootFolderId();
	const spaces = useMemo(
		() => listWikiSpaces(files, rootFolderId),
		[files, rootFolderId],
	);
	const rootPageIds = useMemo(() => spaceRootIds(spaces), [spaces]);
	const [openedByDrop, setOpenedByDrop] = useState<Set<string>>(
		() => new Set(),
	);
	const movingRef = useRef(false);
	const expandedKeys = useMemo(() => {
		if (openedByDrop.size === 0) {
			return routeExpandedKeys;
		}
		const merged = new Set(routeExpandedKeys);
		for (const id of openedByDrop) {
			merged.add(id);
		}
		return merged;
	}, [openedByDrop, routeExpandedKeys]);

	const onPageDrop = useCallback(
		(drop: PageDrop) => {
			if (movingRef.current) {
				return;
			}
			const plan = resolveDropDestination({
				movingPageId: drop.pageId,
				targetPageId: drop.targetPageId,
				dropPosition: drop.dropPosition,
				rootPageIds,
				files,
			});
			if (!plan.ok) {
				return;
			}
			const spaceId = spaceForPage(drop.targetPageId, spaces, files);
			const space = spaces.find((item) => item.rootPageId === spaceId);
			if (space) {
				const keys = getExpandedAncestorPageIds(
					drop.targetPageId,
					files,
					space.rootFolderId,
				);
				if (drop.dropPosition === "on") {
					keys.add(drop.targetPageId);
				}
				setOpenedByDrop(keys);
			}
			movingRef.current = true;
			void executePageMove(drop.pageId, plan.destination)
				.catch((error: unknown) => {
					console.error(error);
					alert(moveErrorMessage(error));
				})
				.finally(() => {
					movingRef.current = false;
				});
		},
		[files, rootPageIds, spaces],
	);

	return (
		<WikiSidebarTree
			aria-label={ariaLabel}
			files={files}
			items={items}
			onPageDrop={onPageDrop}
			rootPageIds={rootPageIds}
			routeExpandedKeys={expandedKeys}
		/>
	);
}
