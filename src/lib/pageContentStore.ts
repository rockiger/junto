/**
 * Dependency-free in-memory LRU cache, in-flight download deduplication, and
 * debounced hover-intent scheduler for wiki pages.
 *
 * What: Holds the RAM page cache (`Map`), tracks active `downloadFile` promises,
 * and schedules intent prefetches without statically importing `localDB`/Dexie.
 * Why: Allows root modules (`googleAuthProvider`, `router` loaders, sidebar/list
 * hover handlers) to clear the cache or trigger prefetches without pulling
 * `dexie` (~65 kB) into the `index` or dashboard chunks.
 * How: Keeps pure in-memory Maps here and dynamically loads `lib/pagePrefetch`
 * only when a hover/focus intent actually fires.
 */

import type { IPage } from "lib/localDB";
import { getFileTree } from "lib/query/files-cache";
import { queryClient } from "lib/query/query-client";

export type CachedPageContent = IPage;

const MAX_CACHE_ENTRIES = 50;
const INTENT_PREFETCH_DELAY_MS = 75;

const contentCache = new Map<string, CachedPageContent>();
const inFlightDownloads = new Map<string, Promise<string | undefined>>();
const pendingPrefetchTimers = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * Checks whether the Google Drive v3 `files` client is initialized on `window.gapi`.
 *
 * What: Guards Drive API calls in cold-boot or test environments where `gapi`
 * exists as a partial stub without `client.drive.files`.
 * Why: Prevents prefetch and cold-load paths from throwing before `gapi.client.drive`
 * is ready.
 * How: Safely traverses `window.gapi?.client?.drive?.files`.
 */
export function hasDriveFilesClient(): boolean {
	if (typeof window === "undefined") {
		return false;
	}
	return Boolean(window.gapi?.client?.drive?.files);
}

/**
 * Reads a cached page entry from RAM and refreshes its LRU recency.
 */
export function getCachedPageContent(
	fileId: string,
): CachedPageContent | undefined {
	const entry = contentCache.get(fileId);
	if (!entry) {
		return undefined;
	}
	// Re-insert so Map iteration order reflects most-recently-used recency.
	contentCache.delete(fileId);
	contentCache.set(fileId, entry);
	return entry;
}

/**
 * Checks whether a cached page entry is at least as recent as Drive's `modifiedTime`.
 */
export function isPageCacheFresh(
	entry: CachedPageContent | undefined,
	remoteModifiedTime: string,
): entry is CachedPageContent {
	return Boolean(entry && entry.editedTime >= remoteModifiedTime);
}

/**
 * Stores or updates a page entry in the bounded in-memory LRU cache.
 */
export function setCachedPageContent(page: CachedPageContent): void {
	contentCache.delete(page.id);
	contentCache.set(page.id, page);

	while (contentCache.size > MAX_CACHE_ENTRIES) {
		const oldestKey = contentCache.keys().next().value;
		if (oldestKey === undefined) {
			break;
		}
		contentCache.delete(oldestKey);
	}
}

/**
 * Looks up an active in-flight download promise for `fileId`, if any.
 */
export function getInFlightPageDownload(
	fileId: string,
): Promise<string | undefined> | undefined {
	return inFlightDownloads.get(fileId);
}

/**
 * Registers an in-flight download promise for `fileId` and removes it once settled.
 */
export function trackInFlightPageDownload(
	fileId: string,
	promise: Promise<string | undefined>,
): Promise<string | undefined> {
	const tracked = promise.finally(() => {
		if (inFlightDownloads.get(fileId) === tracked) {
			inFlightDownloads.delete(fileId);
		}
	});
	inFlightDownloads.set(fileId, tracked);
	return tracked;
}

/**
 * Clears all cached page contents, pending prefetch timers, and in-flight tracking.
 *
 * Why: Must run on sign-out so a subsequent account never sees data from the
 * previous session.
 */
export function clearPageContentCache(): void {
	for (const timer of pendingPrefetchTimers.values()) {
		clearTimeout(timer);
	}
	pendingPrefetchTimers.clear();
	inFlightDownloads.clear();
	contentCache.clear();
}

/**
 * Lazily loads `lib/pagePrefetch` and warms `localDB` + Google Drive content for `fileId`.
 *
 * What: Entry point used by route loaders and hover handlers without statically
 * bundling `localDB`/Dexie into `index` or dashboard chunks.
 * Why: Keeps initial landing and dashboard bundles lean while still prefetching
 * page content before navigation completes.
 * How: Returns immediately on a fresh RAM hit; otherwise dynamically imports
 * `lib/pagePrefetch` (never statically imported elsewhere, so Vite splits it cleanly).
 */
export function triggerPageContentPrefetch(fileId: string): void {
	if (!fileId) {
		return;
	}

	const files = getFileTree(queryClient);
	const fileDescription = files.find((file) => file.id === fileId);
	const cached = getCachedPageContent(fileId);
	if (
		fileDescription &&
		isPageCacheFresh(cached, fileDescription.modifiedTime ?? "")
	) {
		return;
	}

	void import("lib/pagePrefetch")
		.then(({ runPageContentPrefetch }) => runPageContentPrefetch(fileId))
		.catch(() => {
			// Best-effort prefetch; ignore chunk or network failures.
		});
}

/**
 * Schedules route + content prefetching after a short hover/focus intent delay.
 *
 * What: Preloads the `/page/$id` route chunk and warms the page content cache.
 * Why: Avoids triggering Drive downloads when the user sweeps the pointer
 * rapidly across a sidebar tree or file table, while still winning 150–300 ms
 * of head start before a real click.
 * How: Starts a debounced timer per `fileId` that can be cancelled on pointer
 * leave / blur via `cancelPageIntentPrefetch`.
 */
export function schedulePageIntentPrefetch(
	fileId: string,
	preloadRoute?: () => void,
): void {
	if (!fileId) {
		return;
	}

	const files = getFileTree(queryClient);
	const fileDescription = files.find((file) => file.id === fileId);
	const cached = getCachedPageContent(fileId);
	if (
		fileDescription &&
		isPageCacheFresh(cached, fileDescription.modifiedTime ?? "")
	) {
		preloadRoute?.();
		return;
	}

	if (pendingPrefetchTimers.has(fileId)) {
		return;
	}

	const timer = setTimeout(() => {
		pendingPrefetchTimers.delete(fileId);
		preloadRoute?.();
		triggerPageContentPrefetch(fileId);
	}, INTENT_PREFETCH_DELAY_MS);

	pendingPrefetchTimers.set(fileId, timer);
}

/**
 * Cancels a pending hover/focus intent prefetch timer if it has not fired yet.
 */
export function cancelPageIntentPrefetch(fileId: string): void {
	const timer = pendingPrefetchTimers.get(fileId);
	if (timer !== undefined) {
		clearTimeout(timer);
		pendingPrefetchTimers.delete(fileId);
	}
}
