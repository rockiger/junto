import { describe, expect, it } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import type { IFile } from "types/app-state";
import { getFileTree, patchFileCaches, setFileTree } from "./files-cache";

function makeFile(overrides: Partial<IFile> = {}): IFile {
	return {
		capabilities: { canEdit: true },
		id: "file-1",
		mimeType: "text/markdown",
		modifiedByMeTime: "2026-01-01T10:00:00.000Z",
		modifiedTime: "2026-01-01T10:00:00.000Z",
		name: "page.md",
		parents: ["folder-1"],
		starred: false,
		trashed: false,
		...overrides,
	};
}

describe("patchFileCaches", () => {
	it("updates starred in tree and search caches without overwriting modifiedTime", () => {
		const qc = new QueryClient();
		const file = makeFile();
		setFileTree(qc, [file]);
		qc.setQueryData(["files", "search", "page"], [file]);

		patchFileCaches(qc, { starred: true }, file.id);

		const [treeFile] = getFileTree(qc);
		const searchFiles = qc.getQueryData<IFile[]>(["files", "search", "page"]);

		expect(treeFile?.starred).toBe(true);
		expect(treeFile?.modifiedTime).toBe("2026-01-01T10:00:00.000Z");
		expect(treeFile?.modifiedByMeTime).toBe("2026-01-01T10:00:00.000Z");

		expect(searchFiles?.[0]?.starred).toBe(true);
		expect(searchFiles?.[0]?.modifiedTime).toBe("2026-01-01T10:00:00.000Z");
	});

	it("updates properties and bumps modifiedTime when archiving", () => {
		const qc = new QueryClient();
		const file = makeFile();
		setFileTree(qc, [file]);

		patchFileCaches(qc, { properties: { isArchived: "true" } }, file.id);

		const [treeFile] = getFileTree(qc);
		expect(treeFile?.properties?.isArchived).toBe("true");
		expect(treeFile?.modifiedTime).not.toBe("2026-01-01T10:00:00.000Z");
	});

	it("merges properties instead of overwriting sibling keys", () => {
		const qc = new QueryClient();
		const file = makeFile({
			properties: { isArchived: "false", pageName: "Old Wiki" },
		});
		setFileTree(qc, [file]);

		patchFileCaches(qc, { properties: { pageName: "New Wiki" } }, file.id);

		const [treeFile] = getFileTree(qc);
		expect(treeFile?.properties?.pageName).toBe("New Wiki");
		expect(treeFile?.properties?.isArchived).toBe("false");
	});
});
