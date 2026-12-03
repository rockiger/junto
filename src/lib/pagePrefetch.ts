/**
 * Lazy-only entry point for page content prefetching.
 *
 * What: Thin wrapper around `prefetchPageContent` that is only ever imported
 * dynamically via `import("lib/pagePrefetch")`.
 * Why: Prevents Vite from warning `[INEFFECTIVE_DYNAMIC_IMPORT]` while keeping
 * `localDB`/Dexie out of the initial `index` and dashboard bundles.
 * How: Delegates directly to `prefetchPageContent`.
 */

import { prefetchPageContent } from "lib/pageContentCache";

export function runPageContentPrefetch(fileId: string): Promise<void> {
	return prefetchPageContent(fileId);
}
