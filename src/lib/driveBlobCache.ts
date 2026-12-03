/**
 * Bounded, ref-counted LRU cache for Google Drive binary Blob object URLs.
 *
 * What: Deduplicates concurrent Drive blob downloads, caches `blob:` URLs
 * across page visits, supports immediate seeding after uploads/edits, and
 * revokes evicted or retired URLs safely once no component references them.
 * Why: Prevents images and Excalidraw SVG previews from re-downloading from
 * Google Drive on every page switch or immediately after upload, while
 * guaranteeing no `blob:` URL is revoked while still mounted in an `<img>`.
 * How: Tracks active entries in LRU `Map` order alongside a URL-indexed table
 * for ref-counted retirement and a generation counter cleared on sign-out.
 */

type BlobCacheEntry = {
	fileId: string;
	url: string;
	refCount: number;
	retired: boolean;
};

const MAX_CACHED_BLOBS = 60;

const cacheById = new Map<string, BlobCacheEntry>();
const entryByUrl = new Map<string, BlobCacheEntry>();
const inFlight = new Map<string, Promise<BlobCacheEntry>>();
let cacheGeneration = 0;

function promoteEntry(entry: BlobCacheEntry): void {
	if (cacheById.get(entry.fileId) !== entry) {
		return;
	}
	cacheById.delete(entry.fileId);
	cacheById.set(entry.fileId, entry);
}

function revokeAndDeleteEntry(entry: BlobCacheEntry): void {
	if (cacheById.get(entry.fileId) === entry) {
		cacheById.delete(entry.fileId);
	}
	entryByUrl.delete(entry.url);
	URL.revokeObjectURL(entry.url);
}

function evictIdleEntries(): void {
	if (cacheById.size <= MAX_CACHED_BLOBS) {
		return;
	}

	for (const entry of cacheById.values()) {
		if (cacheById.size <= MAX_CACHED_BLOBS) {
			break;
		}
		if (entry.refCount === 0) {
			revokeAndDeleteEntry(entry);
		}
	}
}

/**
 * Synchronously peeks a cached `blob:` URL for `fileId` without mutating
 * reference counts (safe to call during render / `useState` initialization).
 */
export function peekDriveBlobUrl(fileId: string): string | undefined {
	return cacheById.get(fileId)?.url;
}

/**
 * Seeds or replaces the cached `blob:` URL for `fileId` from an already-local
 * `Blob` (e.g. right after uploading an image or saving an Excalidraw SVG).
 *
 * Any previously cached entry for `fileId` is retired and revoked immediately
 * when unreferenced, or deferred until its last mounted consumer releases it.
 */
export function seedDriveBlobUrl(fileId: string, blob: Blob): string {
	const previous = cacheById.get(fileId);
	if (previous) {
		cacheById.delete(fileId);
		previous.retired = true;
		if (previous.refCount === 0) {
			revokeAndDeleteEntry(previous);
		}
	}

	const url = URL.createObjectURL(blob);
	const entry: BlobCacheEntry = {
		fileId,
		url,
		refCount: 0,
		retired: false,
	};
	cacheById.set(fileId, entry);
	entryByUrl.set(url, entry);
	evictIdleEntries();
	return url;
}

/**
 * Acquires a ref-counted `blob:` URL for `fileId`, hitting RAM first and
 * deduplicating concurrent downloads via `fetcher`.
 *
 * Callers must pair every resolved URL with `releaseDriveBlobUrl(url)` on
 * unmount or cancellation.
 */
export async function acquireDriveBlobUrl(
	fileId: string,
	fetcher: (driveFileId: string) => Promise<Blob>,
): Promise<string> {
	const existing = cacheById.get(fileId);
	if (existing) {
		promoteEntry(existing);
		existing.refCount += 1;
		return existing.url;
	}

	let loadPromise = inFlight.get(fileId);
	if (!loadPromise) {
		const startedGeneration = cacheGeneration;
		loadPromise = fetcher(fileId)
			.then((blob) => {
				if (startedGeneration !== cacheGeneration) {
					throw new Error("Drive blob cache cleared");
				}
				const seeded = cacheById.get(fileId);
				if (seeded) {
					promoteEntry(seeded);
					return seeded;
				}
				const url = URL.createObjectURL(blob);
				const entry: BlobCacheEntry = {
					fileId,
					url,
					refCount: 0,
					retired: false,
				};
				cacheById.set(fileId, entry);
				entryByUrl.set(url, entry);
				evictIdleEntries();
				return entry;
			})
			.finally(() => {
				if (inFlight.get(fileId) === loadPromise) {
					inFlight.delete(fileId);
				}
			});
		inFlight.set(fileId, loadPromise);
	}

	const entry = await loadPromise;
	entry.refCount += 1;
	return entry.url;
}

/**
 * Releases a previously acquired `blob:` URL reference.
 *
 * Retired entries are revoked immediately once their reference count hits zero;
 * active entries remain cached until evicted by LRU pressure or sign-out.
 */
export function releaseDriveBlobUrl(url: string): void {
	const entry = entryByUrl.get(url);
	if (!entry) {
		return;
	}
	entry.refCount = Math.max(0, entry.refCount - 1);
	if (entry.refCount === 0 && entry.retired) {
		revokeAndDeleteEntry(entry);
		return;
	}
	evictIdleEntries();
}

/**
 * Clears all cached Drive blob URLs and revokes every tracked object URL.
 *
 * Why: Must run on sign-out so a subsequent Google account never sees cached
 * media from the previous session and no object URLs leak.
 */
export function clearDriveBlobCache(): void {
	cacheGeneration += 1;
	inFlight.clear();
	for (const entry of entryByUrl.values()) {
		URL.revokeObjectURL(entry.url);
	}
	cacheById.clear();
	entryByUrl.clear();
}
