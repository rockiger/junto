import { useMemo } from "react";
import { useLocation } from "@tanstack/react-router";
import { useFileTree } from "lib/query/files-queries";

import { getPageId, isPage } from "../Sidebar-helper";
import { filterWikis, sortWikisBy } from "components/wiki-list/wiki-list-helper";
import { filterIsNotArchived } from "lib/helper/globalStateHelper";
import {
	buildSharedDriveTreeRoots,
	buildSidebarTreeIndexes,
	getExpandedAncestorPageIds,
	isPageUnderWikiRoot,
} from "../SidebarTree/SidebarTree-helper";
import { MovableWikiTree } from "../SidebarTree/MovableWikiTree";

export function SidebarSharedDrives() {
	const { data: initialFiles = [] } = useFileTree();
	const location = useLocation();

	const currentPageId = isPage(location) ? getPageId(location) : null;

	const sharedDriveWikiItems = useMemo(
		() => sortWikisBy("name", filterIsNotArchived(filterWikis(initialFiles))),
		[initialFiles],
	);
	const treeIndexes = useMemo(
		() => buildSidebarTreeIndexes(initialFiles),
		[initialFiles],
	);

	const sharedDriveRoots = useMemo(
		() =>
			buildSharedDriveTreeRoots(
				initialFiles,
				sharedDriveWikiItems,
				treeIndexes,
			),
		[initialFiles, sharedDriveWikiItems, treeIndexes],
	);

	const routeExpandedKeys = useMemo(() => {
		if (!currentPageId) {
			return new Set<string>();
		}

		for (const file of sharedDriveWikiItems) {
			const wikiRootFolderId = file.parents[0];
			if (
				isPageUnderWikiRoot(
					currentPageId,
					wikiRootFolderId,
					initialFiles,
					treeIndexes.filesById,
				)
			) {
				return getExpandedAncestorPageIds(
					currentPageId,
					initialFiles,
					wikiRootFolderId,
					treeIndexes.filesById,
				);
			}
		}

		return new Set<string>();
	}, [currentPageId, initialFiles, sharedDriveWikiItems, treeIndexes]);

	if (sharedDriveRoots.length === 0) {
		return null;
	}

	return (
		<MovableWikiTree
			aria-label="Shared drive wikis"
			items={sharedDriveRoots}
			routeExpandedKeys={routeExpandedKeys}
		/>
	);
}
