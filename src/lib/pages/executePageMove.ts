import { createNewWiki } from "db";
import { moveFile } from "lib/gdrive";
import {
	appendToTree,
	getFileTree,
	patchFileCaches,
	patchFileInSearchCaches,
	setFileTree,
} from "lib/query/files-cache";
import { queryClient } from "lib/query/query-client";
import type { IFile } from "types/app-state";

import {
	findChildFolder,
	isFolderInsidePage,
	isPageInsidePage,
	moveEntries,
	type MoveDestination,
} from "./movePagePlan";

/**
 * Moves a page and the folder that holds its child pages.
 * The file tree is updated before Drive responds, so a drop shows up at once.
 * Entries Drive did not accept are put back. Cache writes stay sequential:
 * parallel patches read the same tree and the later write would drop the earlier one.
 */
export async function executePageMove(
	pageId: string,
	destination: MoveDestination,
): Promise<void> {
	const files = getFileTree(queryClient);
	const page = files.find((file) => file.id === pageId);
	if (!page?.parents?.[0]) {
		throw new Error("The page was not found.");
	}
	assertDestination(pageId, destination, files);

	const placeholderId = rememberPlaceholder(destination, files);
	let targetFolderId = placeholderId ?? folderIdFor(destination, files);
	const entries = moveEntries(pageId, targetFolderId, files);
	const previousParents = new Map<string, string[]>();
	for (const entry of entries) {
		const current = files.find((file) => file.id === entry.id);
		if (current?.parents) {
			previousParents.set(entry.id, [...current.parents]);
		}
	}

	for (const entry of entries) {
		patchFileCaches(queryClient, { parents: [targetFolderId] }, entry.id);
	}

	const movedIds = new Set<string>();
	try {
		if (placeholderId) {
			const createdId = await createChildFolder(destination);
			retargetOptimisticFolder(placeholderId, createdId);
			targetFolderId = createdId;
		}
		// Run independent Drive move requests in parallel while keeping query cache
		// patches sequential below so no update overwrites a sibling patch.
		const moveResults = await Promise.allSettled(
			entries.map(async (entry) => {
				const moved = (await moveFile(
					entry.id,
					entry.sourceId,
					targetFolderId,
				)) as { parents?: string[] };
				return { entry, moved };
			}),
		);
		let firstError: Error | null = null;
		for (const result of moveResults) {
			if (result.status === "fulfilled") {
				const { entry, moved } = result.value;
				movedIds.add(entry.id);
				patchFileCaches(
					queryClient,
					{ parents: moved.parents?.length ? moved.parents : [targetFolderId] },
					entry.id,
				);
			} else {
				console.error(result.reason);
				if (!firstError) {
					firstError = new Error("The page could not be moved.");
				}
			}
		}
		if (firstError) {
			throw firstError;
		}
	} catch (error) {
		for (const entry of entries) {
			if (movedIds.has(entry.id)) {
				continue;
			}
			const parents = previousParents.get(entry.id);
			if (parents) {
				patchFileCaches(queryClient, { parents }, entry.id);
			}
		}
		removeFromTree(placeholderId);
		throw error;
	}
}

export function moveErrorMessage(error: unknown): string {
	if (error instanceof Error && error.message) {
		return error.message;
	}
	return "The page could not be moved.";
}

function assertDestination(
	pageId: string,
	destination: MoveDestination,
	files: IFile[],
): void {
	if (destination.type === "existing-folder") {
		if (
			destination.folderId === pageId ||
			isFolderInsidePage(destination.folderId, pageId, files)
		) {
			throw new Error("A page cannot be moved into its own child pages.");
		}
		return;
	}
	if (isPageInsidePage(destination.parentPageId, pageId, files)) {
		throw new Error("A page cannot be moved into its own child pages.");
	}
}

/**
 * Inserts a local child folder so a drop onto a page without one can render
 * immediately. Returns null when the destination folder already exists.
 */
function rememberPlaceholder(
	destination: MoveDestination,
	files: IFile[],
): string | null {
	if (destination.type !== "create-child-folder") {
		return null;
	}
	if (findChildFolder(destination.parentPageId, files)) {
		return null;
	}
	const id = `optimistic-folder:${destination.parentPageId}`;
	appendToTree(queryClient, {
		capabilities: {},
		id,
		mimeType: "application/vnd.google-apps.folder",
		name: destination.parentPageId,
		parents: [destination.parentFolderId],
		trashed: false,
	});
	return id;
}

function folderIdFor(destination: MoveDestination, files: IFile[]): string {
	if (destination.type === "existing-folder") {
		return destination.folderId;
	}
	const existing = findChildFolder(destination.parentPageId, files);
	if (!existing) {
		throw new Error("The folder for child pages could not be created.");
	}
	return existing.id;
}

async function createChildFolder(
	destination: MoveDestination,
): Promise<string> {
	if (destination.type !== "create-child-folder") {
		throw new Error("The folder for child pages could not be created.");
	}
	const createdId = await createNewWiki({
		name: destination.parentPageId,
		parentId: destination.parentFolderId,
		isWikiRoot: false,
	});
	if (!createdId) {
		throw new Error("The folder for child pages could not be created.");
	}
	return createdId;
}

/** Swaps the local folder id for the Drive id without a second visual jump. */
function retargetOptimisticFolder(fromId: string, toId: string): void {
	const affected: string[] = [];
	const next = getFileTree(queryClient).flatMap((file) => {
		if (file.id === fromId) {
			return [];
		}
		if (file.parents?.[0] !== fromId) {
			return [file];
		}
		affected.push(file.id);
		return [{ ...file, parents: [toId] }];
	});
	setFileTree(queryClient, next);
	for (const id of affected) {
		patchFileInSearchCaches(queryClient, { parents: [toId] }, id);
	}
}

function removeFromTree(fileId: string | null): void {
	if (!fileId) {
		return;
	}
	const tree = getFileTree(queryClient);
	if (!tree.some((file) => file.id === fileId)) {
		return;
	}
	setFileTree(
		queryClient,
		tree.filter((file) => file.id !== fileId),
	);
}
