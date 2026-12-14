import { describe, expect, it, mock } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { OVERVIEW_NAME } from "lib/constants";
import { getFileTree, setFileTree } from "lib/query/files-cache";
import type { IFile } from "types/app-state";
import {
	executeWikiRename,
	getRenamableWikiTarget,
	MAX_WIKI_NAME_BYTES,
	renameWikiErrorMessage,
	validateWikiName,
} from "./renameWiki";

function makeFolder(overrides: Partial<IFile> = {}): IFile {
	return {
		capabilities: { canEdit: true, canRename: true },
		id: "wiki-folder-1",
		mimeType: "application/vnd.google-apps.folder",
		name: "Team Wiki",
		parents: ["drive-root"],
		properties: { wikiRoot: "true" },
		trashed: false,
		...overrides,
	};
}

function makeOverview(overrides: Partial<IFile> = {}): IFile {
	return {
		capabilities: { canEdit: true, canRename: true },
		id: "wiki-overview-1",
		mimeType: "text/markdown",
		name: OVERVIEW_NAME,
		parents: ["wiki-folder-1"],
		properties: { pageName: "Team Wiki" },
		trashed: false,
		...overrides,
	};
}

describe("validateWikiName", () => {
	it("rejects empty and whitespace-only names", () => {
		expect(validateWikiName("")).toEqual({
			ok: false,
			reason: "empty",
			maxBytes: MAX_WIKI_NAME_BYTES,
		});
		expect(validateWikiName("   \t\n ")).toEqual({
			ok: false,
			reason: "empty",
			maxBytes: MAX_WIKI_NAME_BYTES,
		});
	});

	it("trims valid names and allows exact byte boundary", () => {
		expect(validateWikiName("  Product Docs  ")).toEqual({
			ok: true,
			name: "Product Docs",
		});
		const maxAscii = "a".repeat(MAX_WIKI_NAME_BYTES);
		expect(validateWikiName(maxAscii)).toEqual({ ok: true, name: maxAscii });
	});

	it("rejects names exceeding the UTF-8 byte limit (including multibyte characters)", () => {
		const tooLongAscii = "a".repeat(MAX_WIKI_NAME_BYTES + 1);
		expect(validateWikiName(tooLongAscii)).toEqual({
			ok: false,
			reason: "too-long",
			maxBytes: MAX_WIKI_NAME_BYTES,
		});

		// 30 * 4-byte emoji = 120 bytes > 116 bytes
		const tooLongEmoji = "🚀".repeat(30);
		expect(validateWikiName(tooLongEmoji)).toEqual({
			ok: false,
			reason: "too-long",
			maxBytes: MAX_WIKI_NAME_BYTES,
		});
	});
});

describe("getRenamableWikiTarget", () => {
	it("returns target for a named wiki when overview is editable and folder is renamable", () => {
		const folder = makeFolder();
		const overview = makeOverview();
		const target = getRenamableWikiTarget(
			overview.id,
			[folder, overview],
			"my-root-folder",
		);
		expect(target).toEqual({
			overviewFile: overview,
			rootFolder: folder,
			currentName: "Team Wiki",
		});
	});

	it("returns null for My Wiki", () => {
		const myFolder = makeFolder({
			id: "my-root-folder",
			name: "Fulcrum Documents",
		});
		const myOverview = makeOverview({
			id: "my-overview",
			parents: ["my-root-folder"],
			properties: { pageName: "My Wiki" },
		});
		expect(
			getRenamableWikiTarget(
				myOverview.id,
				[myFolder, myOverview],
				"my-root-folder",
			),
		).toBeNull();
	});

	it("returns null for normal pages", () => {
		const folder = makeFolder();
		const page = makeOverview({
			id: "page-1",
			name: "Regular Page.md",
			properties: {},
		});
		expect(
			getRenamableWikiTarget(page.id, [folder, page], "my-root-folder"),
		).toBeNull();
	});

	it("returns null when folder cannot be renamed or overview cannot be edited", () => {
		const nonRenamableFolder = makeFolder({
			capabilities: { canEdit: true, canRename: false },
		});
		const overview = makeOverview();
		expect(
			getRenamableWikiTarget(
				overview.id,
				[nonRenamableFolder, overview],
				"my-root-folder",
			),
		).toBeNull();

		const folder = makeFolder();
		const readonlyOverview = makeOverview({
			capabilities: { canEdit: false, canRename: true },
		});
		expect(
			getRenamableWikiTarget(
				readonlyOverview.id,
				[folder, readonlyOverview],
				"my-root-folder",
			),
		).toBeNull();
	});
});

describe("executeWikiRename", () => {
	it("renames folder, updates overview pageName, and patches both caches while keeping sibling properties", async () => {
		const qc = new QueryClient();
		const folder = makeFolder();
		const overview = makeOverview({
			properties: { pageName: "Team Wiki", isArchived: "false" },
		});
		setFileTree(qc, [folder, overview]);

		const renameFolder = mock(async () => ({}));
		const updateOverviewMetadata = mock(async () => ({}));

		const nextName = await executeWikiRename(
			{ overviewFile: overview, rootFolder: folder, currentName: "Team Wiki" },
			"  Engineering Wiki  ",
			{
				renameFolder,
				updateOverviewMetadata,
				queryClient: qc,
			},
		);

		expect(nextName).toBe("Engineering Wiki");
		expect(renameFolder).toHaveBeenCalledWith(folder.id, "Engineering Wiki");
		expect(updateOverviewMetadata).toHaveBeenCalledWith(overview.id, {
			properties: { pageName: "Engineering Wiki" },
		});

		const tree = getFileTree(qc);
		const updatedFolder = tree.find((f) => f.id === folder.id);
		const updatedOverview = tree.find((f) => f.id === overview.id);

		expect(updatedFolder?.name).toBe("Engineering Wiki");
		expect(updatedOverview?.properties?.pageName).toBe("Engineering Wiki");
		expect(updatedOverview?.properties?.isArchived).toBe("false");
	});

	it("rolls back folder name and leaves cache untouched if metadata update fails", async () => {
		const qc = new QueryClient();
		const folder = makeFolder({ name: "Old Wiki" });
		const overview = makeOverview({ properties: { pageName: "Old Wiki" } });
		setFileTree(qc, [folder, overview]);

		const renameFolder = mock(async () => ({}));
		const updateOverviewMetadata = mock(async () => {
			throw new Error("Drive quota exceeded");
		});

		await expect(
			executeWikiRename(
				{ overviewFile: overview, rootFolder: folder, currentName: "Old Wiki" },
				"New Wiki",
				{
					renameFolder,
					updateOverviewMetadata,
					queryClient: qc,
				},
			),
		).rejects.toThrow("Drive quota exceeded");

		expect(renameFolder.mock.calls).toEqual([
			[folder.id, "New Wiki"],
			[folder.id, "Old Wiki"],
		]);

		const tree = getFileTree(qc);
		expect(tree.find((f) => f.id === folder.id)?.name).toBe("Old Wiki");
		expect(tree.find((f) => f.id === overview.id)?.properties?.pageName).toBe(
			"Old Wiki",
		);
	});
});

describe("renameWikiErrorMessage", () => {
	it("extracts Error and GAPI error messages with a fallback", () => {
		expect(renameWikiErrorMessage(new Error("Boom"))).toBe("Boom");
		expect(
			renameWikiErrorMessage({
				result: { error: { message: "Insufficient permissions" } },
			}),
		).toBe("Insufficient permissions");
		expect(renameWikiErrorMessage(null)).toBe(
			"Could not rename the wiki. Please try again.",
		);
	});
});
