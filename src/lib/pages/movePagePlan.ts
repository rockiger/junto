import type { IFile } from "../../types/app-state";

/**
 * Plans where a page move lands in Drive.
 *
 * Child pages are not stored inside the markdown file. They live in a sibling
 * folder whose name is the parent page id. Moving that folder moves the whole
 * subtree, so a move is the page file plus that folder.
 *
 * The sidebar sorts siblings by name. Dropping before or after a page only
 * chooses that page's parent folder. Dropping on a space root (My Wiki or a
 * shared wiki home) moves into that wiki folder. Dropping on any other page
 * moves into the folder named after that page, creating it when it is missing.
 */

const FOLDER_MIME = "application/vnd.google-apps.folder";

export type PageDropPosition = "on" | "before" | "after";

export type MoveDestination =
	| { type: "existing-folder"; folderId: string }
	| {
			type: "create-child-folder";
			parentPageId: string;
			parentFolderId: string;
	  };

export type MoveBlockReason =
	| "immovable"
	| "missing"
	| "into-subtree"
	| "same-place"
	| "beside-root";

export type MovePlan =
	| { ok: true; destination: MoveDestination }
	| { ok: false; reason: MoveBlockReason };

export type PageDrop = {
	pageId: string;
	targetPageId: string;
	dropPosition: PageDropPosition;
};

type ResolveDropArgs = {
	movingPageId: string;
	targetPageId: string;
	dropPosition: PageDropPosition;
	rootPageIds: ReadonlySet<string>;
	files: IFile[];
};

/**
 * Folder that holds a page's children. The folder sits next to the page file
 * and is named with the page id. Unlike the sidebar lookup, this also finds
 * folders that have no visible child page yet, so an empty folder still moves.
 */
export function findChildFolder(pageId: string, files: IFile[]): IFile | null {
	const page = files.find((file) => file.id === pageId);
	const matches = files.filter(
		(file) =>
			file.name === pageId && file.mimeType === FOLDER_MIME && !file.trashed,
	);
	if (matches.length === 0) {
		return null;
	}
	const besidePage = page
		? matches.find((file) => file.parents?.[0] === page.parents?.[0])
		: undefined;
	return besidePage ?? matches[0];
}

/**
 * True when `folderId` is the child folder of `pageId` or a folder nested inside it.
 * Walks parents, including the folder itself, until a folder name equals the page id.
 */
export function isFolderInsidePage(
	folderId: string,
	pageId: string,
	files: IFile[],
): boolean {
	const filesById = new Map(files.map((file) => [file.id, file]));
	const seen = new Set<string>();
	let current: string | undefined = folderId;

	while (current && !seen.has(current)) {
		seen.add(current);
		const folder = filesById.get(current);
		if (!folder || folder.mimeType !== FOLDER_MIME) {
			return false;
		}
		if (folder.name === pageId) {
			return true;
		}
		current = folder.parents?.[0];
	}

	return false;
}

/** True when `pageId` is `ancestorPageId` or lives under that page's child folder. */
export function isPageInsidePage(
	pageId: string,
	ancestorPageId: string,
	files: IFile[],
): boolean {
	if (pageId === ancestorPageId) {
		return true;
	}
	const page = files.find((file) => file.id === pageId);
	const parentFolderId = page?.parents?.[0];
	if (!parentFolderId) {
		return false;
	}
	return isFolderInsidePage(parentFolderId, ancestorPageId, files);
}

/**
 * Decides whether a drop is allowed and which folder it targets.
 * Space roots are immovable. A page cannot land inside its own subtree.
 * Before/after a space root is rejected: top level is a drop on the root.
 */
export function resolveDropDestination({
	movingPageId,
	targetPageId,
	dropPosition,
	rootPageIds,
	files,
}: ResolveDropArgs): MovePlan {
	if (rootPageIds.has(movingPageId)) {
		return { ok: false, reason: "immovable" };
	}

	const moving = files.find((file) => file.id === movingPageId);
	const target = files.find((file) => file.id === targetPageId);
	if (!moving?.parents?.[0] || !target?.parents?.[0]) {
		return { ok: false, reason: "missing" };
	}

	if (dropPosition === "before" || dropPosition === "after") {
		if (rootPageIds.has(targetPageId)) {
			return { ok: false, reason: "beside-root" };
		}
		return planMoveToFolder(moving, target.parents[0], files);
	}

	if (dropPosition !== "on") {
		return { ok: false, reason: "missing" };
	}

	if (isPageInsidePage(targetPageId, movingPageId, files)) {
		return { ok: false, reason: "into-subtree" };
	}

	if (rootPageIds.has(targetPageId)) {
		return planMoveToFolder(moving, target.parents[0], files);
	}

	const childFolder = findChildFolder(targetPageId, files);
	if (childFolder) {
		if (isFolderInsidePage(childFolder.id, movingPageId, files)) {
			return { ok: false, reason: "into-subtree" };
		}
		return planMoveToFolder(moving, childFolder.id, files);
	}

	return {
		ok: true,
		destination: {
			type: "create-child-folder",
			parentPageId: targetPageId,
			parentFolderId: target.parents[0],
		},
	};
}

/**
 * Drive entries that still need a new parent. The page file and its child
 * folder are independent, so one of them can already sit in the target.
 */
export function moveEntries(
	pageId: string,
	destinationFolderId: string,
	files: IFile[],
): { id: string; sourceId: string }[] {
	const page = files.find((file) => file.id === pageId);
	if (!page?.parents?.[0]) {
		return [];
	}

	const entries: { id: string; sourceId: string }[] = [];
	if (page.parents[0] !== destinationFolderId) {
		entries.push({ id: page.id, sourceId: page.parents[0] });
	}

	const childFolder = findChildFolder(pageId, files);
	if (
		childFolder?.parents?.[0] &&
		childFolder.id !== destinationFolderId &&
		childFolder.parents[0] !== destinationFolderId
	) {
		entries.push({ id: childFolder.id, sourceId: childFolder.parents[0] });
	}

	return entries;
}

function planMoveToFolder(
	moving: IFile,
	folderId: string,
	files: IFile[],
): MovePlan {
	if (isFolderInsidePage(folderId, moving.id, files)) {
		return { ok: false, reason: "into-subtree" };
	}
	if (alreadyThere(moving, files, folderId)) {
		return { ok: false, reason: "same-place" };
	}
	return { ok: true, destination: { type: "existing-folder", folderId } };
}

/** The page and its child folder are both already in `folderId`. */
function alreadyThere(page: IFile, files: IFile[], folderId: string): boolean {
	if (page.parents[0] !== folderId) {
		return false;
	}
	const childFolder = findChildFolder(page.id, files);
	if (!childFolder?.parents?.[0]) {
		return true;
	}
	return childFolder.parents[0] === folderId;
}
