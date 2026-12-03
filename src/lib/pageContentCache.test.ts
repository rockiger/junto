import { beforeEach, describe, expect, it, mock } from "bun:test";
import type { IPage } from "lib/localDB";
import type { IFile } from "types/app-state";
import {
	clearPageContentCache,
	downloadAndCachePageContent,
	getCachedPageContent,
	isPageCacheFresh,
	prefetchPageContent,
	setCachedPageContent,
} from "./pageContentCache";

function makeFile(id: string, modifiedTime: string): IFile {
	return {
		id,
		name: `${id}.md`,
		parents: ["root"],
		mimeType: "text/markdown",
		capabilities: { canEdit: true },
		trashed: false,
		modifiedTime,
	};
}

describe("pageContentCache", () => {
	beforeEach(() => {
		clearPageContentCache();
	});

	it("stores, reads, and clears cached pages with LRU eviction", () => {
		for (let i = 0; i < 55; i += 1) {
			setCachedPageContent({
				id: `page-${i}`,
				content: `content-${i}`,
				editedTime: "2026-01-01T00:00:00.000Z",
				modifiedTime: "2026-01-01T00:00:00.000Z",
			});
		}

		expect(getCachedPageContent("page-0")).toBeUndefined();
		expect(getCachedPageContent("page-4")).toBeUndefined();
		expect(getCachedPageContent("page-5")?.content).toBe("content-5");
		expect(getCachedPageContent("page-54")?.content).toBe("content-54");

		clearPageContentCache();
		expect(getCachedPageContent("page-54")).toBeUndefined();
	});

	it("deduplicates concurrent downloads for the same fileId", async () => {
		let resolveDownload!: (value: string) => void;
		const fetcher = mock(
			() =>
				new Promise<string>((resolve) => {
					resolveDownload = resolve;
				}),
		);
		const persistPage = mock(async (_page: IPage) => "page-1");

		const first = downloadAndCachePageContent(
			"page-1",
			"2026-01-02T00:00:00.000Z",
			{ fetcher, persistPage },
		);
		const second = downloadAndCachePageContent(
			"page-1",
			"2026-01-02T00:00:00.000Z",
			{ fetcher, persistPage },
		);

		expect(fetcher).toHaveBeenCalledTimes(1);
		resolveDownload("# Hello");

		const [result1, result2] = await Promise.all([first, second]);
		expect(result1).toBe("# Hello");
		expect(result2).toBe("# Hello");
		expect(persistPage).toHaveBeenCalledTimes(1);
		expect(getCachedPageContent("page-1")?.content).toBe("# Hello");
	});

	it("warms RAM from localDB without calling Drive when localDB is fresh", async () => {
		const fetcher = mock(async () => "# Remote");
		const persistPage = mock(async (_page: IPage) => "page-fresh");
		const getLocalPage = mock(
			async (): Promise<IPage> => ({
				id: "page-fresh",
				content: "# Local Fresh",
				editedTime: "2026-01-05T00:00:00.000Z",
				modifiedTime: "2026-01-05T00:00:00.000Z",
			}),
		);

		await prefetchPageContent("page-fresh", {
			fetcher,
			persistPage,
			getLocalPage,
			getTree: () => [makeFile("page-fresh", "2026-01-04T00:00:00.000Z")],
		});

		expect(fetcher).toHaveBeenCalledTimes(0);
		const cached = getCachedPageContent("page-fresh");
		expect(cached?.content).toBe("# Local Fresh");
		expect(isPageCacheFresh(cached, "2026-01-04T00:00:00.000Z")).toBe(true);
	});

	it("downloads fresh content when localDB entry is stale", async () => {
		const fetcher = mock(async () => "# Updated Remote");
		const persistPage = mock(async (_page: IPage) => "page-stale");
		const getLocalPage = mock(
			async (): Promise<IPage> => ({
				id: "page-stale",
				content: "# Old Local",
				editedTime: "2026-01-01T00:00:00.000Z",
				modifiedTime: "2026-01-01T00:00:00.000Z",
			}),
		);

		await prefetchPageContent("page-stale", {
			fetcher,
			persistPage,
			getLocalPage,
			getTree: () => [makeFile("page-stale", "2026-01-10T00:00:00.000Z")],
		});

		expect(fetcher).toHaveBeenCalledTimes(1);
		expect(persistPage).toHaveBeenCalledTimes(1);
		expect(getCachedPageContent("page-stale")?.content).toBe(
			"# Updated Remote",
		);
	});
});
