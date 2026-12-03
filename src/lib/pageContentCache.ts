/**
 * IndexedDB + Google Drive backed page content cache operations.
 *
 * What: Combines the pure RAM store (`pageContentStore`) with `localDB`
 * persistence and Google Drive `downloadFile()` deduplication.
 * Why: Keeps `localDB`/Dexie scoped to the page route and lazy prefetch chunk
 * while sharing one deduplicated in-flight download registry.
 * How: Re-exports the pure RAM helpers and adds `downloadAndCachePageContent`
 * and `prefetchPageContent`.
 */

import { downloadFile } from "lib/gdrive";
import { getPageById, type IPage, putPage } from "lib/localDB";
import {
	getCachedPageContent,
	getInFlightPageDownload,
	hasDriveFilesClient,
	isPageCacheFresh,
	setCachedPageContent,
	trackInFlightPageDownload,
} from "lib/pageContentStore";
import { getFileTree } from "lib/query/files-cache";
import { queryClient } from "lib/query/query-client";
import type { IFile } from "types/app-state";

export {
	type CachedPageContent,
	cancelPageIntentPrefetch,
	clearPageContentCache,
	getCachedPageContent,
	hasDriveFilesClient,
	isPageCacheFresh,
	schedulePageIntentPrefetch,
	setCachedPageContent,
	triggerPageContentPrefetch,
} from "lib/pageContentStore";

export interface DownloadAndCacheOptions {
	fetcher?: (fileId: string) => Promise<string | undefined>;
	persistPage?: (page: IPage) => Promise<unknown>;
}

/**
 * Downloads a page's Markdown content from Drive with in-flight deduplication
 * and persists the result to both `localDB` and the in-memory LRU cache.
 *
 * What: Shares a single active network Promise across overlapping callers
 * (e.g. hover prefetch + route navigation).
 * Why: Avoids redundant Google Drive downloads and ensures every fetched page
 * warms both IndexedDB and RAM.
 * How: Keys active promises by `fileId` in `pageContentStore` so callers in
 * different chunks share the exact same in-flight request.
 */
export function downloadAndCachePageContent(
	fileId: string,
	remoteModifiedTime: string,
	options: DownloadAndCacheOptions = {},
): Promise<string | undefined> {
	const existing = getInFlightPageDownload(fileId);
	if (existing) {
		return existing;
	}

	const fetcher =
		options.fetcher ??
		((id: string) => downloadFile(id) as Promise<string | undefined>);
	const persistPage = options.persistPage ?? putPage;

	const promise = (async () => {
		const content = await fetcher(fileId);
		if (content !== undefined) {
			const page: IPage = {
				id: fileId,
				content,
				editedTime: remoteModifiedTime,
				modifiedTime: remoteModifiedTime,
			};
			setCachedPageContent(page);
			await persistPage(page);
		}
		return content;
	})();

	return trackInFlightPageDownload(fileId, promise);
}

export interface PrefetchPageOptions extends DownloadAndCacheOptions {
	getLocalPage?: (fileId: string) => Promise<IPage | undefined>;
	getTree?: () => IFile[];
}

/**
 * Best-effort warm-up of a wiki page into the in-memory cache (from `localDB`
 * first, falling back to Google Drive if stale or missing).
 *
 * What: Prepares page content before the user clicks a link or tree item.
 * Why: Turns page switches into near-instant 0 ms transitions without showing
 * loading spinners.
 * How: Checks RAM first, promotes fresh or stale `localDB` entries into RAM,
 * and kicks off a deduplicated background Drive download only when metadata is
 * known and `localDB` is missing or older than `modifiedTime`.
 */
export async function prefetchPageContent(
	fileId: string,
	options: PrefetchPageOptions = {},
): Promise<void> {
	if (!fileId) {
		return;
	}

	const files = options.getTree ? options.getTree() : getFileTree(queryClient);
	const fileDescription = files.find((file) => file.id === fileId);
	const remoteModified = fileDescription?.modifiedTime ?? "";

	const cached = getCachedPageContent(fileId);
	if (fileDescription && isPageCacheFresh(cached, remoteModified)) {
		return;
	}

	try {
		const getLocal = options.getLocalPage ?? getPageById;
		const localPage = await getLocal(fileId);
		if (localPage) {
			const latestCached = getCachedPageContent(fileId);
			if (!latestCached || localPage.editedTime >= latestCached.editedTime) {
				setCachedPageContent(localPage);
			}
			if (fileDescription && localPage.editedTime >= remoteModified) {
				return;
			}
		}

		if (!fileDescription) {
			return;
		}
		if (!options.fetcher && !hasDriveFilesClient()) {
			return;
		}

		await downloadAndCachePageContent(fileId, remoteModified, options);
	} catch {
		// Prefetch is best-effort; navigation will handle and surface real errors.
	}
}
