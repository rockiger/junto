import { describe, expect, it } from "bun:test";
import type { IFile } from "../../../types/app-state";
import { buildChildPageTree } from "./childPageTree";

function file(partial: Pick<IFile, "id" | "name" | "parents">): IFile {
	return {
		capabilities: {},
		mimeType: "text/markdown",
		trashed: false,
		...partial,
	};
}

/** Spiegelt getChildren: Kinder liegen im Ordner, dessen Name die Seiten-ID ist. */
function listChildren(files: IFile[]) {
	return (parent: IFile) => {
		const folder = files.find((entry) => entry.name === parent.id);
		if (!folder) return [];
		return files.filter(
			(entry) =>
				entry.parents.includes(folder.id) && entry.name.endsWith(".md"),
		);
	};
}

function titleOf(file: IFile) {
	return file.name.replace(/\.md$/, "");
}

describe("buildChildPageTree", () => {
	it("returns a title-sorted list of direct children", () => {
		const files = [
			file({ id: "page-a", name: "Parent.md", parents: ["root"] }),
			file({ id: "folder-a", name: "page-a", parents: ["root"] }),
			file({ id: "page-z", name: "Zeta.md", parents: ["folder-a"] }),
			file({ id: "page-b", name: "Alpha.md", parents: ["folder-a"] }),
		];

		expect(
			buildChildPageTree(files[0], listChildren(files), titleOf),
		).toEqual([
			{ children: [], id: "page-b", title: "Alpha" },
			{ children: [], id: "page-z", title: "Zeta" },
		]);
	});

	it("nests descendants and stops on a cycle", () => {
		const files = [
			file({ id: "page-a", name: "Parent.md", parents: ["root"] }),
			file({ id: "folder-a", name: "page-a", parents: ["root"] }),
			file({ id: "page-b", name: "Beta.md", parents: ["folder-a"] }),
			file({ id: "folder-b", name: "page-b", parents: ["folder-a"] }),
			file({ id: "page-c", name: "Gamma.md", parents: ["folder-b"] }),
			file({ id: "folder-c", name: "page-c", parents: ["folder-b"] }),
			file({ id: "page-a", name: "Parent.md", parents: ["folder-c"] }),
		];

		expect(
			buildChildPageTree(files[0], listChildren(files), titleOf),
		).toEqual([
			{
				children: [{ children: [], id: "page-c", title: "Gamma" }],
				id: "page-b",
				title: "Beta",
			},
		]);
	});
});
