import { describe, expect, test } from "bun:test";
import type {
	CreateMarkdownFileInput,
	DriveClient,
	DriveFile,
	UpdateMetadataInput,
} from "./client";
import {
	FOLDER_MIME,
	FOLDER_NAME,
	FulcrumWikiService,
	OVERVIEW_NAME,
} from "./wikiService";

/**
 * In-Memory-Mock des `DriveClient` für deterministische Wiki-Logik-Tests.
 */
class FakeDriveClient implements DriveClient {
	files: Map<string, DriveFile>;
	contents: Map<string, string>;
	private seq = 1;

	constructor(initialFiles: DriveFile[], initialContents: Record<string, string>) {
		this.files = new Map(initialFiles.map((f) => [f.id, { ...f }]));
		this.contents = new Map(Object.entries(initialContents));
	}

	async listFiles(query = "trashed=false"): Promise<DriveFile[]> {
		const all = [...this.files.values()].filter((f) => !f.trashed);
		const termMatch = query.match(/fullText contains '([^']+)'/);
		if (!termMatch) {
			return all;
		}
		const term = termMatch[1].toLowerCase();
		return all.filter((f) => {
			const content = (this.contents.get(f.id) ?? "").toLowerCase();
			return (
				f.name.toLowerCase().includes(term) || content.includes(term)
			);
		});
	}

	async getFileMetadata(fileId: string): Promise<DriveFile> {
		const file = this.files.get(fileId);
		if (!file) throw new Error(`File not found: ${fileId}`);
		return { ...file };
	}

	async getFileContent(fileId: string): Promise<string> {
		return this.contents.get(fileId) ?? "";
	}

	async createMarkdownFile(input: CreateMarkdownFileInput): Promise<DriveFile> {
		const id = `new-file-${this.seq++}`;
		const file: DriveFile = {
			id,
			name: input.name,
			mimeType: "text/markdown",
			parents: [input.parentId],
			properties: input.properties,
			modifiedTime: "2026-11-24T12:00:00.000Z",
			trashed: false,
		};
		this.files.set(id, file);
		this.contents.set(id, input.content);
		return { ...file };
	}

	async updateFileContent(fileId: string, content: string): Promise<DriveFile> {
		const existing = this.files.get(fileId);
		if (!existing) throw new Error(`File not found: ${fileId}`);
		this.contents.set(fileId, content);
		existing.modifiedTime = "2026-11-24T13:00:00.000Z";
		return { ...existing };
	}

	async updateFileMetadata(
		fileId: string,
		metadata: UpdateMetadataInput,
	): Promise<DriveFile> {
		const existing = this.files.get(fileId);
		if (!existing) throw new Error(`File not found: ${fileId}`);
		if (metadata.name) existing.name = metadata.name;
		if (metadata.properties) {
			existing.properties = {
				...existing.properties,
				...Object.fromEntries(
					Object.entries(metadata.properties).filter(
						([, v]) => v !== null,
					) as [string, string][],
				),
			};
		}
		existing.modifiedTime = "2026-11-24T13:05:00.000Z";
		return { ...existing };
	}

	async createFolder(input: {
		name: string;
		parentId: string;
	}): Promise<DriveFile> {
		const id = `new-folder-${this.seq++}`;
		const folder: DriveFile = {
			id,
			name: input.name,
			mimeType: FOLDER_MIME,
			parents: [input.parentId],
			trashed: false,
		};
		this.files.set(id, folder);
		return { ...folder };
	}

	async moveFile(
		fileId: string,
		_removeParentId: string,
		addParentId: string,
	): Promise<DriveFile> {
		const existing = this.files.get(fileId);
		if (!existing) throw new Error(`File not found: ${fileId}`);
		existing.parents = [addParentId];
		return { ...existing };
	}
}

function createFixture() {
	const drive = new FakeDriveClient(
		[
			{
				id: "folder-my-wiki",
				name: FOLDER_NAME,
				mimeType: FOLDER_MIME,
				parents: ["root"],
				trashed: false,
			},
			{
				id: "page-my-home",
				name: OVERVIEW_NAME,
				mimeType: "text/markdown",
				parents: ["folder-my-wiki"],
				modifiedTime: "2026-11-20T10:00:00.000Z",
				trashed: false,
			},
			{
				id: "page-arch",
				name: "Architecture.md",
				mimeType: "text/markdown",
				parents: ["folder-my-wiki"],
				modifiedTime: "2026-11-21T10:00:00.000Z",
				trashed: false,
			},
			{
				id: "folder-arch-children",
				name: "page-arch",
				mimeType: FOLDER_MIME,
				parents: ["folder-my-wiki"],
				trashed: false,
			},
			{
				id: "page-docker",
				name: "Docker Setup.md",
				mimeType: "text/markdown",
				parents: ["folder-arch-children"],
				modifiedTime: "2026-11-22T10:00:00.000Z",
				trashed: false,
			},
			{
				id: "page-archived",
				name: "Old Notes.md",
				mimeType: "text/markdown",
				parents: ["folder-my-wiki"],
				properties: { isArchived: "true" },
				modifiedTime: "2026-11-01T10:00:00.000Z",
				trashed: false,
			},
			{
				id: "asset-excalidraw",
				name: "diagram-123.excalidraw.json",
				mimeType: "application/json",
				parents: ["folder-my-wiki"],
				trashed: false,
			},
			{
				id: "folder-team",
				name: "Team Space",
				mimeType: FOLDER_MIME,
				parents: ["root"],
				properties: { wikiRoot: "true" },
				trashed: false,
			},
			{
				id: "page-team-home",
				name: OVERVIEW_NAME,
				mimeType: "text/markdown",
				parents: ["folder-team"],
				properties: { pageName: "Engineering" },
				trashed: false,
			},
		],
		{
			"page-my-home": "# Welcome\nHome page",
			"page-arch": "---\npageWidth: wide\n---\n# Architecture\nOverview text",
			"page-docker": "# Docker\nRun with Coolify.",
			"page-archived": "# Old Notes\nDocker legacy info.",
			"page-team-home": "# Engineering",
		},
	);

	const service = new FulcrumWikiService(drive, "https://fulcrum.wiki");
	return { drive, service };
}

describe("FulcrumWikiService", () => {
	test("lists My Wiki and shared spaces", async () => {
		const { service } = createFixture();
		const spaces = await service.listSpaces();

		expect(spaces.map((s) => s.name)).toEqual(["My Wiki", "Engineering"]);
		expect(spaces[0].rootPageId).toBe("page-my-home");
		expect(spaces[1].rootPageId).toBe("page-team-home");
	});

	test("builds nested page tree via parentPageId sibling folders and hides archived/assets", async () => {
		const { service } = createFixture();
		const trees = await service.getWikiTree({ spaceId: "My Wiki" });

		expect(trees).toHaveLength(1);
		expect(trees[0].pages).toHaveLength(1);
		expect(trees[0].pages[0].title).toBe("Architecture");
		expect(trees[0].pages[0].children).toHaveLength(1);
		expect(trees[0].pages[0].children[0].title).toBe("Docker Setup");
	});

	test("searches active pages by default and optionally includes archived pages", async () => {
		const { service } = createFixture();

		const active = await service.searchPages({ query: "Docker" });
		expect(active.map((r) => r.pageId)).toEqual(["page-docker"]);
		expect(active[0].breadcrumbs).toEqual([
			"My Wiki",
			"Architecture",
			"Docker Setup",
		]);

		const withArchived = await service.searchPages({
			query: "Docker",
			includeArchived: true,
		});
		expect(withArchived.map((r) => r.pageId).sort()).toEqual([
			"page-archived",
			"page-docker",
		]);
	});

	test("reads page with stripped pageWidth frontmatter, breadcrumbs, and childPages", async () => {
		const { service } = createFixture();
		const page = await service.readPage("page-arch");

		expect(page.title).toBe("Architecture");
		expect(page.pageWidth).toBe("wide");
		expect(page.markdown).toBe("# Architecture\nOverview text");
		expect(page.childPages).toEqual([
			{ pageId: "page-docker", title: "Docker Setup" },
		]);
		expect(page.url).toBe("https://fulcrum.wiki/page/page-arch");
	});

	test("creates child page and automatically creates parent child-folder if missing", async () => {
		const { drive, service } = createFixture();

		const created = await service.createPage({
			parentPageId: "page-docker",
			title: "Coolify Env Vars",
			content: "# Env Vars\nSet MCP_TOKEN_SECRET",
		});

		expect(created.title).toBe("Coolify Env Vars");
		const createdFile = drive.files.get(created.pageId)!;
		const childFolder = drive.files.get(createdFile.parents![0])!;
		expect(childFolder.name).toBe("page-docker");
		expect(childFolder.parents).toEqual(["folder-arch-children"]);
	});

	test("updatePage preserves pageWidth frontmatter and enforces optimistic locking", async () => {
		const { drive, service } = createFixture();

		// Konflikt bei falscher expectedModifiedTime
		await expect(
			service.updatePage({
				pageId: "page-arch",
				content: "# New",
				expectedModifiedTime: "2020-01-01T00:00:00.000Z",
			}),
		).rejects.toThrow("Conflict");

		// Gültiges Update bewahrt `pageWidth: wide`
		await service.updatePage({
			pageId: "page-arch",
			content: "# Architecture v2",
			expectedModifiedTime: "2026-11-21T10:00:00.000Z",
		});

		expect(drive.contents.get("page-arch")).toBe(
			"---\npageWidth: wide\n---\n# Architecture v2",
		);
	});

	test("movePage moves page plus child folder and prevents subtree cycles", async () => {
		const { drive, service } = createFixture();

		// Zyklus blockieren: Architecture in eigene Unterseite Docker Setup verschieben
		await expect(
			service.movePage({
				pageId: "page-arch",
				targetParentPageId: "page-docker",
			}),
		).rejects.toThrow("descendant");

		// Space-Root darf nicht verschoben werden
		await expect(
			service.movePage({
				pageId: "page-my-home",
				targetParentPageId: "page-team-home",
			}),
		).rejects.toThrow("cannot be moved");

		// Gültiger Move in Engineering-Space verschiebt Seite + Child-Ordner
		const moved = await service.movePage({
			pageId: "page-arch",
			targetParentPageId: "page-team-home",
		});
		expect(moved.movedChildFolder).toBe(true);
		expect(drive.files.get("page-arch")?.parents).toEqual(["folder-team"]);
		expect(drive.files.get("folder-arch-children")?.parents).toEqual([
			"folder-team",
		]);
	});

	test("archivePage soft-archives and restores without deleting", async () => {
		const { drive, service } = createFixture();

		const archived = await service.archivePage({ pageId: "page-docker" });
		expect(archived.archived).toBe(true);
		expect(drive.files.get("page-docker")?.properties?.isArchived).toBe("true");

		const restored = await service.archivePage({
			pageId: "page-docker",
			archived: false,
		});
		expect(restored.archived).toBe(false);
		expect(drive.files.get("page-docker")?.properties?.isArchived).toBe(
			"false",
		);
	});
});
