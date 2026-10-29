import { describe, expect, test } from "bun:test";
import type { IFile } from "../../types/app-state";
import {
	findChildFolder,
	isFolderInsidePage,
	moveEntries,
	resolveDropDestination,
	type PageDropPosition,
} from "./movePagePlan";

/**
 * R
 * ├── O          space root
 * ├── A.md + folder A
 * │   └── B.md + folder B
 * │       └── C.md
 * ├── D.md + empty folder D
 * └── E.md       no child folder
 */
function entry(
	id: string,
	name: string,
	parent: string,
	mimeType: IFile["mimeType"],
	trashed = false,
): IFile {
	return {
		capabilities: {},
		id,
		name,
		parents: [parent],
		mimeType,
		trashed,
	};
}

const folder = (id: string, parent: string, name: string, trashed = false) =>
	entry(id, name, parent, "application/vnd.google-apps.folder", trashed);

const page = (id: string, parent: string) =>
	entry(id, `${id}.md`, parent, "text/markdown");

const files: IFile[] = [
	folder("R", "drive", "root"),
	page("O", "R"),
	page("A", "R"),
	folder("FA", "R", "A"),
	page("B", "FA"),
	folder("FB", "FA", "B"),
	page("C", "FB"),
	page("D", "R"),
	folder("FD", "R", "D"),
	page("E", "R"),
];

const roots = new Set(["O"]);

function resolve(
	movingPageId: string,
	targetPageId: string,
	dropPosition: PageDropPosition,
	tree: IFile[] = files,
) {
	return resolveDropDestination({
		movingPageId,
		targetPageId,
		dropPosition,
		rootPageIds: roots,
		files: tree,
	});
}

describe("resolveDropDestination", () => {
	test("moves a nested page onto an ancestor's child folder", () => {
		expect(resolve("C", "A", "on")).toEqual({
			ok: true,
			destination: { type: "existing-folder", folderId: "FA" },
		});
	});

	test("rejects a move into the page's own subtree", () => {
		expect(resolve("A", "C", "on")).toEqual({
			ok: false,
			reason: "into-subtree",
		});
		expect(resolve("A", "A", "on")).toEqual({
			ok: false,
			reason: "into-subtree",
		});
		expect(resolve("B", "C", "before")).toEqual({
			ok: false,
			reason: "into-subtree",
		});
	});

	test("before and after share the target page's parent folder", () => {
		const before = resolve("C", "B", "before");
		const after = resolve("C", "B", "after");
		expect(before).toEqual({
			ok: true,
			destination: { type: "existing-folder", folderId: "FA" },
		});
		expect(after).toEqual(before);
	});

	test("drops on a space root into the wiki folder", () => {
		expect(resolve("B", "O", "on")).toEqual({
			ok: true,
			destination: { type: "existing-folder", folderId: "R" },
		});
	});

	test("rejects a page that is already in that folder with its children", () => {
		expect(resolve("A", "O", "on")).toEqual({
			ok: false,
			reason: "same-place",
		});
	});

	test("still moves when the page is in place but its child folder is not", () => {
		const drifted: IFile[] = [
			...files,
			page("P", "R"),
			folder("FP", "X", "P"),
		];
		expect(resolve("P", "O", "on", drifted)).toEqual({
			ok: true,
			destination: { type: "existing-folder", folderId: "R" },
		});
		expect(moveEntries("P", "R", drifted)).toEqual([
			{ id: "FP", sourceId: "X" },
		]);
	});

	test("space roots cannot move and cannot be siblings", () => {
		expect(resolve("O", "A", "on")).toEqual({
			ok: false,
			reason: "immovable",
		});
		expect(resolve("A", "O", "before")).toEqual({
			ok: false,
			reason: "beside-root",
		});
		expect(resolve("A", "O", "after")).toEqual({
			ok: false,
			reason: "beside-root",
		});
	});

	test("creates a child folder when the target page has none", () => {
		expect(resolve("C", "E", "on")).toEqual({
			ok: true,
			destination: {
				type: "create-child-folder",
				parentPageId: "E",
				parentFolderId: "R",
			},
		});
	});

	test("uses an empty child folder instead of creating another", () => {
		expect(resolve("C", "D", "on")).toEqual({
			ok: true,
			destination: { type: "existing-folder", folderId: "FD" },
		});
	});

	test("rejects an unknown page", () => {
		expect(resolve("missing", "A", "on")).toEqual({
			ok: false,
			reason: "missing",
		});
	});
});

describe("findChildFolder", () => {
	test("finds a folder named with the page id even without child pages", () => {
		expect(findChildFolder("D", files)?.id).toBe("FD");
	});

	test("prefers the folder that sits next to the page file", () => {
		const tree = [...files, folder("other", "X", "A")];
		expect(findChildFolder("A", tree)?.id).toBe("FA");
	});

	test("ignores a trashed folder", () => {
		const tree = files.map((file) =>
			file.id === "FD" ? { ...file, trashed: true } : file,
		);
		expect(findChildFolder("D", tree)).toBeNull();
	});
});

describe("subtree and move entries", () => {
	test("a nested child folder is inside the ancestor page", () => {
		expect(isFolderInsidePage("FB", "A", files)).toBe(true);
		expect(isFolderInsidePage("R", "A", files)).toBe(false);
	});

	test("moving a page also moves the folder that holds its children", () => {
		expect(moveEntries("B", "R", files)).toEqual([
			{ id: "B", sourceId: "FA" },
			{ id: "FB", sourceId: "FA" },
		]);
	});

	test("leaves a child folder that is already in the target", () => {
		expect(moveEntries("C", "FB", files)).toEqual([]);
	});
});
