import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import {
	acquireDriveBlobUrl,
	clearDriveBlobCache,
	peekDriveBlobUrl,
	releaseDriveBlobUrl,
	seedDriveBlobUrl,
} from "./driveBlobCache";

describe("driveBlobCache", () => {
	const originalCreateObjectURL = URL.createObjectURL;
	const originalRevokeObjectURL = URL.revokeObjectURL;
	let nextUrlId = 0;
	let revokedUrls: string[] = [];

	beforeEach(() => {
		nextUrlId = 0;
		revokedUrls = [];
		URL.createObjectURL = () => `blob:test-${++nextUrlId}`;
		URL.revokeObjectURL = (url: string) => {
			revokedUrls.push(url);
		};
		clearDriveBlobCache();
	});

	afterEach(() => {
		clearDriveBlobCache();
		URL.createObjectURL = originalCreateObjectURL;
		URL.revokeObjectURL = originalRevokeObjectURL;
	});

	it("deduplicates concurrent downloads and caches resolved URLs across visits", async () => {
		let resolveBlob!: (blob: Blob) => void;
		const fetcher = mock(
			() =>
				new Promise<Blob>((resolve) => {
					resolveBlob = resolve;
				}),
		);

		const firstPromise = acquireDriveBlobUrl("img-1", fetcher);
		const secondPromise = acquireDriveBlobUrl("img-1", fetcher);
		expect(fetcher).toHaveBeenCalledTimes(1);

		resolveBlob(new Blob(["png-bytes"], { type: "image/png" }));
		const [url1, url2] = await Promise.all([firstPromise, secondPromise]);

		expect(url1).toBe("blob:test-1");
		expect(url2).toBe("blob:test-1");
		expect(peekDriveBlobUrl("img-1")).toBe("blob:test-1");

		releaseDriveBlobUrl(url1);
		releaseDriveBlobUrl(url2);
		expect(revokedUrls).toEqual([]);

		// Subsequent visit hits cache synchronously without calling fetcher again.
		const url3 = await acquireDriveBlobUrl("img-1", fetcher);
		expect(url3).toBe("blob:test-1");
		expect(fetcher).toHaveBeenCalledTimes(1);
		releaseDriveBlobUrl(url3);
	});

	it("seeds fresh uploads and defers revoking replaced URLs until active readers release them", async () => {
		const fetcher = mock(async () => new Blob(["v1"], { type: "image/svg+xml" }));
		const v1Url = await acquireDriveBlobUrl("svg-1", fetcher);
		expect(v1Url).toBe("blob:test-1");

		// Replace while v1Url is still referenced by a mounted <img>.
		const v2Url = seedDriveBlobUrl(
			"svg-1",
			new Blob(["v2"], { type: "image/svg+xml" }),
		);
		expect(v2Url).toBe("blob:test-2");
		expect(peekDriveBlobUrl("svg-1")).toBe("blob:test-2");
		expect(revokedUrls).toEqual([]);

		// Once the old consumer unmounts, the retired v1 URL is revoked immediately.
		releaseDriveBlobUrl(v1Url);
		expect(revokedUrls).toEqual(["blob:test-1"]);

		// New readers get v2 without calling Drive.
		const acquiredV2 = await acquireDriveBlobUrl("svg-1", fetcher);
		expect(acquiredV2).toBe("blob:test-2");
		expect(fetcher).toHaveBeenCalledTimes(1);
		releaseDriveBlobUrl(acquiredV2);
	});

	it("evicts oldest idle entries past LRU limit while keeping active referenced entries alive", async () => {
		const fetcher = mock(async () => new Blob(["x"]));
		const pinnedUrl = await acquireDriveBlobUrl("pinned", fetcher);

		for (let i = 0; i < 65; i += 1) {
			seedDriveBlobUrl(`idle-${i}`, new Blob([String(i)]));
		}

		// Pinned entry is still referenced so it must survive eviction.
		expect(peekDriveBlobUrl("pinned")).toBe(pinnedUrl);
		expect(revokedUrls).not.toContain(pinnedUrl);
		// Oldest idle entries were evicted and revoked.
		expect(peekDriveBlobUrl("idle-0")).toBeUndefined();
		expect(peekDriveBlobUrl("idle-64")).toBeDefined();

		releaseDriveBlobUrl(pinnedUrl);
	});

	it("revokes all tracked object URLs on clearDriveBlobCache (sign-out)", async () => {
		const url1 = seedDriveBlobUrl("a", new Blob(["a"]));
		const url2 = seedDriveBlobUrl("b", new Blob(["b"]));

		clearDriveBlobCache();

		expect(peekDriveBlobUrl("a")).toBeUndefined();
		expect(peekDriveBlobUrl("b")).toBeUndefined();
		expect(revokedUrls).toEqual([url1, url2]);
	});
});
