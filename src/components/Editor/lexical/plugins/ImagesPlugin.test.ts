import { describe, expect, it, mock } from "bun:test";
import { createHeadlessEditor } from "@lexical/headless";
import { DRAG_DROP_PASTE } from "@lexical/rich-text";
import { $createParagraphNode, $getRoot, type LexicalEditor } from "lexical";
import { $exportWikiMarkdown, WIKI_NODES } from "../markdown";
import { registerImagesPlugin } from "./ImagesPlugin";

function createEditor(options: {
	uploadImage?: (file: File) => Promise<{ src: string; altText: string }>;
	onUploadError?: (err: unknown, file: File) => void;
}) {
	const editor = createHeadlessEditor({
		nodes: WIKI_NODES,
		onError: (error) => {
			throw error;
		},
	});
	editor.update(
		() => {
			const root = $getRoot();
			const paragraph = $createParagraphNode();
			root.append(paragraph);
			paragraph.selectStart();
		},
		{ discrete: true },
	);
	registerImagesPlugin(editor, options);
	return editor;
}

function readMarkdown(editor: LexicalEditor): string {
	let md = "";
	editor.read(() => {
		md = $exportWikiMarkdown();
	});
	return md;
}

async function flushAsync() {
	await new Promise((resolve) => setTimeout(resolve, 10));
}

describe("registerImagesPlugin DRAG_DROP_PASTE", () => {
	it("uploads dropped image files via uploadImage and inserts Drive image markdown instead of data URLs", async () => {
		const uploadImage = mock(async (file: File) => ({
			src: "gdrive-file:img-123",
			altText: file.name,
		}));
		const editor = createEditor({ uploadImage });
		const file = new File(["binary"], "photo.png", { type: "image/png" });

		let handled = false;
		editor.update(
			() => {
				handled = editor.dispatchCommand(DRAG_DROP_PASTE, [file]);
			},
			{ discrete: true },
		);

		expect(handled).toBe(true);
		await flushAsync();

		expect(uploadImage).toHaveBeenCalledTimes(1);
		expect(uploadImage).toHaveBeenCalledWith(file);
		const markdown = readMarkdown(editor);
		expect(markdown).toContain("![photo.png](gdrive-file:img-123)");
		expect(markdown).not.toContain("data:image");
	});

	it("preserves drop order when multiple images are dropped at once", async () => {
		const uploadImage = mock(async (file: File) => {
			if (file.name === "first.png") {
				await new Promise((resolve) => setTimeout(resolve, 15));
				return { src: "gdrive-file:img-1", altText: "first.png" };
			}
			return { src: "gdrive-file:img-2", altText: "second.png" };
		});
		const editor = createEditor({ uploadImage });
		const first = new File(["1"], "first.png", { type: "image/png" });
		const second = new File(["2"], "second.png", { type: "image/png" });

		editor.update(
			() => {
				editor.dispatchCommand(DRAG_DROP_PASTE, [first, second]);
			},
			{ discrete: true },
		);

		await new Promise((resolve) => setTimeout(resolve, 40));

		const markdown = readMarkdown(editor);
		const firstIdx = markdown.indexOf("![first.png](gdrive-file:img-1)");
		const secondIdx = markdown.indexOf("![second.png](gdrive-file:img-2)");
		expect(firstIdx).toBeGreaterThanOrEqual(0);
		expect(secondIdx).toBeGreaterThan(firstIdx);
	});

	it("ignores non-image files and returns false", async () => {
		const uploadImage = mock(async () => ({
			src: "gdrive-file:should-not-happen",
			altText: "nope",
		}));
		const editor = createEditor({ uploadImage });
		const pdf = new File(["%PDF"], "doc.pdf", { type: "application/pdf" });

		let handled = true;
		editor.update(
			() => {
				handled = editor.dispatchCommand(DRAG_DROP_PASTE, [pdf]);
			},
			{ discrete: true },
		);

		expect(handled).toBe(false);
		await flushAsync();
		expect(uploadImage).not.toHaveBeenCalled();
	});

	it("does not upload when editor is read-only", async () => {
		const uploadImage = mock(async () => ({
			src: "gdrive-file:img-ro",
			altText: "ro.png",
		}));
		const editor = createEditor({ uploadImage });
		editor.setEditable(false);
		const file = new File(["img"], "ro.png", { type: "image/png" });

		let handled = true;
		editor.update(
			() => {
				handled = editor.dispatchCommand(DRAG_DROP_PASTE, [file]);
			},
			{ discrete: true },
		);

		expect(handled).toBe(false);
		await flushAsync();
		expect(uploadImage).not.toHaveBeenCalled();
	});

	it("reports upload errors via onUploadError and does not fall back to base64", async () => {
		const uploadError = new Error("Drive API unavailable");
		const uploadImage = mock(async () => {
			throw uploadError;
		});
		const onUploadError = mock(() => {});
		const editor = createEditor({ uploadImage, onUploadError });
		const file = new File(["img"], "broken.png", { type: "image/png" });

		editor.update(
			() => {
				editor.dispatchCommand(DRAG_DROP_PASTE, [file]);
			},
			{ discrete: true },
		);

		await flushAsync();

		expect(onUploadError).toHaveBeenCalledTimes(1);
		expect(onUploadError).toHaveBeenCalledWith(uploadError, file);
		expect(readMarkdown(editor)).toBe("");
	});
});
