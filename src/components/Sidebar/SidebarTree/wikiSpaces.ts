import { MYHOME } from "lib/constants";
import { isArchived } from "lib/helper/globalStateHelper";
import type { IFile } from "types/app-state";

import { getOverviewFileId, isPageUnderWikiRoot } from "./SidebarTree-helper";

export type WikiSpace = {
	rootPageId: string;
	rootFolderId: string;
	label: string;
};

/**
 * My Wiki plus every shared wiki home. These page ids are the space roots:
 * they cannot be dragged, and a drop on them means the top level of that wiki.
 */
export function listWikiSpaces(
	files: IFile[],
	myRootFolderId: string | null,
): WikiSpace[] {
	const spaces: WikiSpace[] = [];
	const seen = new Set<string>();
	const overviewId = getOverviewFileId(files, myRootFolderId);

	if (overviewId && myRootFolderId) {
		spaces.push({
			rootPageId: overviewId,
			rootFolderId: myRootFolderId,
			label: MYHOME,
		});
		seen.add(overviewId);
	}

	const shared = files
		.filter((file) => {
			if (seen.has(file.id) || file.trashed || isArchived(file)) {
				return false;
			}
			return Boolean(file.properties?.pageName && file.parents?.[0]);
		})
		.map((file) => ({
			rootPageId: file.id,
			rootFolderId: file.parents[0],
			label: String(file.properties?.pageName),
		}))
		.sort((a, b) => a.label.localeCompare(b.label, "en"));

	return [...spaces, ...shared];
}

export function spaceRootIds(spaces: readonly WikiSpace[]): Set<string> {
	return new Set(spaces.map((space) => space.rootPageId));
}

/** Space that currently contains the page, otherwise the first space. */
export function spaceForPage(
	pageId: string,
	spaces: readonly WikiSpace[],
	files: IFile[],
): string | null {
	const match = spaces.find(
		(space) =>
			space.rootPageId === pageId ||
			isPageUnderWikiRoot(pageId, space.rootFolderId, files),
	);
	return match?.rootPageId ?? spaces[0]?.rootPageId ?? null;
}
