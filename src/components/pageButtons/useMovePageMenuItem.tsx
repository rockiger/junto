import { useFileTree, useRootFolderId } from "lib/query/files-queries";
import FolderMoveIcon from "mdi-react/FolderMoveOutlineIcon";
import { lazy, Suspense, useMemo, useState } from "react";

import {
	listWikiSpaces,
	spaceRootIds,
} from "../Sidebar/SidebarTree/wikiSpaces";

const LazyMovePageDialog = lazy(() =>
	import("../Sidebar/SidebarTree/MovePageDialog").then((module) => ({
		default: module.MovePageDialog,
	})),
);

/**
 * "Move" entry for the page menu. Space homes stay put, so they get no item.
 * The dialog itself is loaded on demand and commits only when the user presses Move.
 */
export function useMovePageMenuItem(fileId: string) {
	const { data: files = [] } = useFileTree();
	const rootFolderId = useRootFolderId();
	const [openFor, setOpenFor] = useState<string | null>(null);
	const immovable = useMemo(
		() => spaceRootIds(listWikiSpaces(files, rootFolderId)).has(fileId),
		[fileId, files, rootFolderId],
	);

	return {
		item: immovable
			? null
			: {
					key: "move",
					name: "Move",
					icon: FolderMoveIcon,
					handler: () => setOpenFor(fileId),
				},
		dialog:
			openFor === fileId ? (
				<Suspense fallback={null}>
					<LazyMovePageDialog
						onClose={() => setOpenFor(null)}
						pageId={fileId}
					/>
				</Suspense>
			) : null,
	};
}
