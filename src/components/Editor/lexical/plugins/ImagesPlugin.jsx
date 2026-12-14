import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { DRAG_DROP_PASTE } from "@lexical/rich-text";
import { mergeRegister } from "@lexical/utils";
import imageExtensions from "image-extensions";
import isUrl from "is-url";
import {
	$insertNodes,
	COMMAND_PRIORITY_EDITOR,
	COMMAND_PRIORITY_LOW,
	createCommand,
	PASTE_COMMAND,
} from "lexical";
import { useFileTree } from "lib/query/files-queries";
import { useEffect, useRef } from "react";
import { uploadImageToDrive } from "../lib/uploadImage";
import { $createImageNode, ImageNode } from "../nodes/ImageNode";

export const INSERT_IMAGE_COMMAND = createCommand("INSERT_IMAGE_COMMAND");

function isImageUrl(url) {
	try {
		return imageExtensions.includes(new URL(url).pathname.split(".").pop());
	} catch {
		return false;
	}
}

/**
 * Registers image insertion, drag-and-drop/paste file uploads, and pasted image URL handling.
 *
 * What: Wires `INSERT_IMAGE_COMMAND`, `DRAG_DROP_PASTE`, and `PASTE_COMMAND`
 * on a Lexical editor instance.
 * Why: Keeping registration decoupled from React hooks lets headless unit tests
 * verify drag-and-drop upload behavior directly without a DOM tree.
 * How: Filters dropped/pasted `File` objects to `image/*`, uploads them
 * sequentially via `uploadImage` so insertion order is preserved, and inserts
 * the resulting Drive image nodes instead of base64 data URLs.
 */
export function registerImagesPlugin(
	editor,
	{ uploadImage, onUploadError } = {},
) {
	if (!editor.hasNodes([ImageNode])) {
		throw new Error("ImagesPlugin: ImageNode not registered on editor");
	}

	return mergeRegister(
		editor.registerCommand(
			INSERT_IMAGE_COMMAND,
			(payload) => {
				$insertNodes([$createImageNode(payload)]);
				return true;
			},
			COMMAND_PRIORITY_EDITOR,
		),
		editor.registerCommand(
			DRAG_DROP_PASTE,
			(files) => {
				if (!editor.isEditable() || !uploadImage) return false;
				const imageFiles = files.filter((file) =>
					file?.type?.startsWith("image/"),
				);
				if (imageFiles.length === 0) return false;

				(async () => {
					for (const file of imageFiles) {
						try {
							const payload = await uploadImage(file);
							if (payload) {
								editor.dispatchCommand(INSERT_IMAGE_COMMAND, payload);
							}
						} catch (err) {
							onUploadError?.(err, file);
						}
					}
				})();

				return true;
			},
			COMMAND_PRIORITY_LOW,
		),
		editor.registerCommand(
			PASTE_COMMAND,
			(event) => {
				const text =
					event instanceof ClipboardEvent
						? event.clipboardData?.getData("text/plain")
						: null;
				if (!text || !isUrl(text) || !isImageUrl(text)) {
					return false;
				}
				event.preventDefault();
				editor.dispatchCommand(INSERT_IMAGE_COMMAND, { src: text });
				return true;
			},
			COMMAND_PRIORITY_LOW,
		),
	);
}

/**
 * Lexical plugin for inserting images via command, URL paste, or drag-and-drop/file paste.
 *
 * What: Uploads dropped or pasted image files to the current page's Google Drive
 * folder and inserts Google Drive image references into the document.
 * Why: Prevents dropped/pasted images from being embedded as base64 data URLs
 * inside the Markdown file.
 * How: Stores the latest `fileId` and file tree in refs so `registerImagesPlugin`
 * only binds once per editor instance while always reading fresh upload context.
 */
export default function ImagesPlugin({ fileId }) {
	const [editor] = useLexicalComposerContext();
	const { data: initialFiles = [] } = useFileTree();
	const contextRef = useRef({ fileId, initialFiles });
	contextRef.current = { fileId, initialFiles };

	useEffect(() => {
		return registerImagesPlugin(editor, {
			uploadImage: (file) =>
				uploadImageToDrive({
					file,
					fileId: contextRef.current.fileId,
					files: contextRef.current.initialFiles,
				}),
			onUploadError: (err) => {
				console.error("Image upload failed", err);
				alert("Could not upload image. Please try again.");
			},
		});
	}, [editor]);

	return null;
}
