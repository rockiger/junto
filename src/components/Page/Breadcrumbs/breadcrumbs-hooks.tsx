import { useFileTree } from "lib/query/files-queries";
import { useMemo } from "react";
import type { IFile } from "types/app-state";

import { getChildren, getMetaById, getParents } from "./Breadcrumbs-helper";

const EMPTY_BREADCRUMBS: {
	parentPages: Array<{ file: IFile; children: IFile[] }>;
	childPages: IFile[];
} = {
	parentPages: [],
	childPages: [],
};

/**
 * Derives breadcrumb ancestor chains and sibling/child menus synchronously from
 * the cached file tree.
 *
 * What: Computes `parentPages` and `childPages` for `fileId` inside `useMemo`.
 * Why: Replaces three chained `useState` + `useEffect` hooks that triggered
 * 2–3 cascading renders and header layout shifts on every page switch.
 * How: Resolves the current file via `getMetaById`, maps `getParents` with
 * their child lists, and computes direct children in a single memoized pass.
 */
export const useBreadcrumbs = (fileId: string) => {
	const { data: files = [] } = useFileTree();

	return useMemo(() => {
		if (!fileId || files.length === 0) {
			return EMPTY_BREADCRUMBS;
		}

		const file = getMetaById(fileId, files);
		if (!file) {
			return EMPTY_BREADCRUMBS;
		}

		const parentPages = getParents(file, files).map((el: IFile) => ({
			file: el,
			children: getChildren(el, files),
		}));
		const childPages = getChildren(file, files);

		return { parentPages, childPages };
	}, [fileId, files]);
};
