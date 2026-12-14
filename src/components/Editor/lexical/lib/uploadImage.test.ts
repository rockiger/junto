import { describe, expect, it, mock } from "bun:test";
import { driveImageSrc } from "lib/gdrive";
import type { IFile } from "types/app-state";
import { resolveImageFileName, uploadImageToDrive } from "./uploadImage";

const MOCK_FILES = [
	{
		id: "page-1",
		name: "Welcome.md",
		parents: ["folder-wiki"],
	},
] as IFile[];

describe("resolveImageFileName", () => {
	it("returns trimmed file.name when present", () => {
		const file = new File(["bytes"], "  diagram.png  ", { type: "image/png" });
		expect(resolveImageFileName(file, 1234)).toBe("diagram.png");
	});

	it("generates a timestamped fallback name for unnamed image files", () => {
		expect(
			resolveImageFileName(new File(["x"], "", { type: "image/png" }), 1000),
		).toBe("image-1000.png");
		expect(
			resolveImageFileName(new File(["x"], "", { type: "image/jpeg" }), 2000),
		).toBe("image-2000.jpg");
		expect(
			resolveImageFileName(
				new File(["x"], "", { type: "image/svg+xml" }),
				3000,
			),
		).toBe("image-3000.svg");
		expect(
			resolveImageFileName(new File(["x"], "   ", { type: "" }), 4000),
		).toBe("image-4000.png");
	});
});

describe("uploadImageToDrive", () => {
	it("uploads into the current page's parent folder, updates caches, and returns a Drive image src", async () => {
		const file = new File(["img"], "screenshot.png", { type: "image/png" });
		const uploadedFile = {
			id: "drive-img-42",
			name: "screenshot.png",
			parents: ["folder-wiki"],
		} as IFile;

		const uploadBinaryFile = mock(async () => uploadedFile);
		const seedDriveBlobUrl = mock(() => {});
		const appendToTree = mock(() => {});

		const payload = await uploadImageToDrive({
			file,
			fileId: "page-1",
			files: MOCK_FILES,
			deps: { uploadBinaryFile, seedDriveBlobUrl, appendToTree },
		});

		expect(uploadBinaryFile).toHaveBeenCalledTimes(1);
		expect(uploadBinaryFile).toHaveBeenCalledWith({
			file,
			parentId: "folder-wiki",
			name: "screenshot.png",
		});
		expect(seedDriveBlobUrl).toHaveBeenCalledWith("drive-img-42", file);
		expect(appendToTree).toHaveBeenCalledTimes(1);
		expect(payload).toEqual({
			src: driveImageSrc("drive-img-42"),
			altText: "screenshot.png",
		});
	});

	it("throws when fileId is missing or the page's parent folder cannot be resolved", async () => {
		const file = new File(["img"], "photo.png", { type: "image/png" });

		await expect(
			uploadImageToDrive({ file, fileId: undefined, files: MOCK_FILES }),
		).rejects.toThrow("No page id for image upload");

		await expect(
			uploadImageToDrive({ file, fileId: "unknown-page", files: MOCK_FILES }),
		).rejects.toThrow('Parent folder not found for page "unknown-page"');
	});
});
