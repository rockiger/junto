import type { QueryClient } from "@tanstack/react-query";
import type { IFile } from "types/app-state";

import { queryKeys } from "./query-keys";

type FileChange = {
	id?: string;
	mimeType?: IFile["mimeType"];
	modifiedByMeTime?: string;
	modifiedTime?: string;
	name?: string;
	ownedByMe?: boolean;
	parents?: Array<string>;
	properties?: { [key: string]: unknown };
	shared?: boolean;
	viewedByMe?: boolean;
	viewedByMeTime?: string;
};

/**
 * Checks whether a cache patch only records a page view.
 *
 * What: Returns true when `change` contains only `viewedByMe` / `viewedByMeTime`.
 * Why: Opening a page should not overwrite its `modifiedTime` in the file cache,
 * otherwise "Last edited" would always show the current timestamp on view.
 * How: Inspects the keys of `change` against the view-only field set.
 */
function isViewOnlyChange(change: FileChange): boolean {
	const keys = Object.keys(change);
	return (
		keys.length > 0 &&
		keys.every((key) => key === "viewedByMe" || key === "viewedByMeTime")
	);
}

function patchFileInList(
	change: FileChange,
	files: IFile[],
	id: string,
): IFile[] {
	const viewOnly = isViewOnlyChange(change);
	return files.map((item) => {
		if (item.id !== id) {
			return item;
		}
		if (viewOnly) {
			return {
				...item,
				...change,
			};
		}
		const now = new Date().toISOString();
		return {
			...item,
			...change,
			modifiedByMeTime: change.modifiedByMeTime ?? now,
			modifiedTime: change.modifiedTime ?? now,
		};
	});
}

export function getFileTree(queryClient: QueryClient): IFile[] {
	return queryClient.getQueryData<IFile[]>(queryKeys.filesTree) ?? [];
}

export function setFileTree(queryClient: QueryClient, files: IFile[]): void {
	queryClient.setQueryData(queryKeys.filesTree, files);
}

export function appendToTree(queryClient: QueryClient, file: IFile): void {
	const tree = getFileTree(queryClient);
	queryClient.setQueryData(queryKeys.filesTree, [...tree, file]);
}

export function upsertFilesInTree(
	queryClient: QueryClient,
	newFiles: IFile[],
): void {
	const tree = getFileTree(queryClient);
	let next = [...tree];
	for (const file of newFiles) {
		const idx = next.findIndex((item) => item.id === file.id);
		if (idx >= 0) {
			next[idx] = file;
		} else {
			next = [...next, file];
		}
	}
	setFileTree(queryClient, next);
}

export function patchFileInTree(
	queryClient: QueryClient,
	change: FileChange,
	id: string,
): void {
	const tree = getFileTree(queryClient);
	queryClient.setQueryData(
		queryKeys.filesTree,
		patchFileInList(change, tree, id),
	);
}

export function patchFileInSearchCaches(
	queryClient: QueryClient,
	change: FileChange,
	id: string,
): void {
	const queries = queryClient.getQueriesData<IFile[]>({
		queryKey: ["files", "search"],
	});

	for (const [key, data] of queries) {
		if (!data?.some((item) => item.id === id)) {
			continue;
		}
		queryClient.setQueryData(key, patchFileInList(change, data, id));
	}
}

export function patchFileCaches(
	queryClient: QueryClient,
	change: FileChange,
	id: string,
): void {
	patchFileInTree(queryClient, change, id);
	patchFileInSearchCaches(queryClient, change, id);
}
