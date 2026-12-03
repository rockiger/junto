/**
 * Lazy-only entry point for page content prefetching and background `localDB`
 * seeding.
 *
 * What: Thin wrapper around `prefetchPageContent` and `putPage` that is only
 * ever imported dynamically via `import("lib/pagePrefetch")`.
 * Why: Prevents Vite from warning `[INEFFECTIVE_DYNAMIC_IMPORT]` while keeping
 * `localDB`/Dexie out of the initial `index` and dashboard bundles.
 * How: Delegates directly to `prefetchPageContent` and `putPage`.
 */

import { type IPage, putPage } from "lib/localDB";
import { prefetchPageContent } from "lib/pageContentCache";

export function runPageContentPrefetch(fileId: string): Promise<void> {
	return prefetchPageContent(fileId);
}

/**
 * Persists a newly created page into IndexedDB (`localDB`) in the background
 * without pulling Dexie into the root `index` chunk.
 */
export function persistSeededPage(page: IPage): Promise<string> {
	return putPage(page);
}
