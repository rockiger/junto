import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import { createFile } from "db";
import { getPageById, localDB } from "lib/localDB";
import {
	clearPageContentCache,
	getCachedPageContent,
} from "lib/pageContentStore";
import { getFileTree, setFileTree } from "lib/query/files-cache";
import { queryClient } from "lib/query/query-client";
import { getAppState, resetAppStore, setAppState } from "store/app-store";
import type { IFile } from "types/app-state";

type GapiWindow = Window & {
	gapi: {
		client: Record<string, unknown>;
	};
};

function makeDriveFile(overrides: Partial<IFile> = {}): IFile {
	return {
		id: "created-file-1",
		name: "Untitled page.md",
		parents: ["parent-folder-1"],
		mimeType: "text/markdown",
		capabilities: { canEdit: true },
		trashed: false,
		modifiedTime: "2026-04-01T10:00:00.000Z",
		...overrides,
	};
}

describe("db.createFile", () => {
	const gapiWindow = window as unknown as GapiWindow;
	let originalClient: Record<string, unknown>;
	let originalAlert: typeof globalThis.alert;
	let filesCreateMock: ReturnType<typeof mock>;
	let permissionsCreateMock: ReturnType<typeof mock>;
	let requestMock: ReturnType<typeof mock>;
	let alertMock: ReturnType<typeof mock>;

	beforeEach(async () => {
		originalClient = gapiWindow.gapi.client;
		originalAlert = globalThis.alert;

		filesCreateMock = mock(async () => ({
			result: makeDriveFile({ id: "empty-page-1" }),
		}));
		permissionsCreateMock = mock(async () => ({ result: {} }));
		requestMock = mock(async () => ({
			result: makeDriveFile({
				id: "overview-page-1",
				name: "_myDrive_overview_please_do_not_touch.md",
				properties: { pageName: "Team Wiki" },
			}),
		}));
		alertMock = mock(() => {});

		gapiWindow.gapi.client = {
			...originalClient,
			request: requestMock,
			drive: {
				files: {
					create: filesCreateMock,
				},
				permissions: {
					create: permissionsCreateMock,
				},
			},
		};
		globalThis.alert = alertMock as unknown as typeof globalThis.alert;

		clearPageContentCache();
		resetAppStore();
		queryClient.clear();
		setFileTree(queryClient, []);
		await localDB.pages.clear();
	});

	afterEach(async () => {
		gapiWindow.gapi.client = originalClient;
		globalThis.alert = originalAlert;
		clearPageContentCache();
		resetAppStore();
		queryClient.clear();
		await localDB.pages.clear();
	});

	it("creates an empty page in one files.create call and seeds RAM + tree caches", async () => {
		setAppState({ isCreatingNewFile: true });

		const createdId = await createFile(
			"Untitled page.md",
			"parent-folder-1",
			"",
		);

		expect(createdId).toBe("empty-page-1");
		expect(filesCreateMock).toHaveBeenCalledTimes(1);
		expect(requestMock).toHaveBeenCalledTimes(0);

		const createArgs = filesCreateMock.mock.calls[0]?.[0] as {
			resource: Record<string, unknown>;
			supportsAllDrives: boolean;
		};
		expect(createArgs.supportsAllDrives).toBe(true);
		expect(createArgs.resource).toEqual({
			name: "Untitled page.md",
			mimeType: "text/markdown",
			parents: ["parent-folder-1"],
		});

		const tree = getFileTree(queryClient);
		expect(tree).toHaveLength(1);
		expect(tree[0]?.id).toBe("empty-page-1");

		const ramCached = getCachedPageContent("empty-page-1");
		expect(ramCached).toEqual({
			id: "empty-page-1",
			content: "",
			editedTime: "2026-04-01T10:00:00.000Z",
			modifiedTime: "2026-04-01T10:00:00.000Z",
		});
		expect(getAppState().isCreatingNewFile).toBe(false);
	});

	it("creates a pre-filled page in one multipart POST and persists to localDB", async () => {
		setAppState({ isCreatingNewFile: true });

		const createdId = await createFile(
			"_myDrive_overview_please_do_not_touch.md",
			"wiki-root-1",
			"# Welcome to Team Wiki",
			"Team Wiki",
		);

		expect(createdId).toBe("overview-page-1");
		expect(requestMock).toHaveBeenCalledTimes(1);
		expect(filesCreateMock).toHaveBeenCalledTimes(0);

		const requestArgs = requestMock.mock.calls[0]?.[0] as {
			method: string;
			params: Record<string, unknown>;
			body: string;
		};
		expect(requestArgs.method).toBe("POST");
		expect(requestArgs.params.uploadType).toBe("multipart");
		expect(requestArgs.params.useContentAsIndexableText).toBe(true);
		expect(requestArgs.params.supportsAllDrives).toBe(true);
		expect(requestArgs.body).toContain('"pageName":"Team Wiki"');
		expect(requestArgs.body).toContain('"parents":["wiki-root-1"]');
		expect(requestArgs.body).toContain("# Welcome to Team Wiki");

		const tree = getFileTree(queryClient);
		expect(tree).toHaveLength(1);
		expect(tree[0]?.id).toBe("overview-page-1");

		const ramCached = getCachedPageContent("overview-page-1");
		expect(ramCached?.content).toBe("# Welcome to Team Wiki");

		// Wait for the lazy background `persistSeededPage` write into fake-indexeddb.
		let localPage = await getPageById("overview-page-1");
		for (let attempt = 0; attempt < 25 && !localPage; attempt += 1) {
			await new Promise((resolve) => setTimeout(resolve, 20));
			localPage = await getPageById("overview-page-1");
		}
		expect(localPage?.content).toBe("# Welcome to Team Wiki");
		expect(localPage?.modifiedTime).toBe("2026-04-01T10:00:00.000Z");
	});

	it("resets isCreatingNewFile and returns undefined when Drive creation fails", async () => {
		setAppState({ isCreatingNewFile: true });
		filesCreateMock.mockImplementationOnce(async () => {
			throw new Error("Drive unavailable");
		});

		const createdId = await createFile(
			"Untitled page.md",
			"parent-folder-1",
			"",
		);

		expect(createdId).toBeUndefined();
		expect(alertMock).toHaveBeenCalledTimes(1);
		expect(getFileTree(queryClient)).toHaveLength(0);
		expect(getAppState().isCreatingNewFile).toBe(false);
	});
});
