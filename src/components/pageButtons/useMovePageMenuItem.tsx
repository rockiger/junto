import { useFileTree, useRootFolderId } from "lib/query/files-queries";
import FolderMoveIcon from "mdi-react/FolderMoveOutlineIcon";
import { useMemo, useState } from "react";

import { MovePageDialog } from "../Sidebar/SidebarTree/MovePageDialog";
import {
	listWikiSpaces,
	spaceRootIds,
} from "../Sidebar/SidebarTree/wikiSpaces";

/**
 * "Move" entry for the page menu. Space homes stay put, so they get no item.
 * The dialog itself commits only when the user presses Move.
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
		dialog: (
			<MovePageDialog
				onClose={() => setOpenFor(null)}
				pageId={openFor === fileId ? fileId : null}
			/>
		),
	};
}
