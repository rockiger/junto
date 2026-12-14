/**
 * Shared Google Drive image upload helper for the Lexical wiki editor.
 *
 * What: Uploads an image `File` into the current wiki page's Google Drive
 * parent folder, seeds the local blob preview cache, updates the React Query
 * file tree, and returns `{ src, altText }` ready for `INSERT_IMAGE_COMMAND`.
 * Why: Both the toolbar file picker (`ToolbarPlugin`) and drag-and-drop /
 * clipboard pastes (`ImagesPlugin`) must persist images as Drive files instead
 * of embedding base64 data URLs into Markdown.
 * How: Resolves the page's parent folder via `getParentFolderId`, ensures a
 * non-empty file name for unnamed clipboard pastes, uploads via
 * `uploadBinaryFile`, and returns a Google Drive image payload via `driveImageSrc`.
 */

import { getParentFolderId } from "components/Sidebar/Sidebar-helper";
import { seedDriveBlobUrl } from "lib/driveBlobCache";
import { driveImageSrc, uploadBinaryFile } from "lib/gdrive";
import { appendToTree } from "lib/query/files-cache";
import { queryClient } from "lib/query/query-client";
import type { IFile } from "types/app-state";

export interface UploadedImagePayload {
	src: string;
	altText: string;
}

export interface UploadImageDeps {
	uploadBinaryFile?: typeof uploadBinaryFile;
	seedDriveBlobUrl?: typeof seedDriveBlobUrl;
	appendToTree?: typeof appendToTree;
}

const MIME_SUBTYPE_EXTENSIONS: Record<string, string> = {
	jpeg: "jpg",
	"svg+xml": "svg",
	"x-icon": "ico",
};

/**
 * Ensures an uploaded image file has a usable file name for Google Drive.
 *
 * What: Returns `file.name` when present, or generates a timestamped fallback
 * name based on the image MIME subtype.
 * Why: Clipboard-pasted screenshots in some browsers arrive with an empty
 * `file.name`, which would otherwise create unnamed Drive files.
 * How: Trims `file.name` and falls back to `image-<timestamp>.<ext>`.
 */
export function resolveImageFileName(file: File, now = Date.now()): string {
	const trimmed = file.name?.trim();
	if (trimmed) return trimmed;

	const subtype = file.type?.split("/")[1]?.toLowerCase() ?? "";
	const ext =
		MIME_SUBTYPE_EXTENSIONS[subtype] ??
		(subtype.replace(/[^a-z0-9]/g, "") || "png");
	return `image-${now}.${ext}`;
}

/**
 * Uploads an image file to the current page's Google Drive folder.
 *
 * What: Persists `file` in Google Drive next to the page identified by `fileId`
 * and updates local caches so the image renders immediately without a roundtrip.
 * Why: Centralizes the upload pipeline so toolbar uploads, drag-and-drop, and
 * clipboard image pastes behave identically.
 * How: Looks up the parent folder from `files`, calls `uploadBinaryFile`,
 * seeds the blob cache, appends to the file tree, and returns `{ src, altText }`.
 */
export async function uploadImageToDrive({
	file,
	fileId,
	files,
	deps,
}: {
	file: File;
	fileId: string | undefined;
	files: IFile[];
	deps?: UploadImageDeps;
}): Promise<UploadedImagePayload> {
	if (!fileId) {
		throw new Error("No page id for image upload");
	}

	const pageFile = files.find((item) => item.id === fileId);
	if (!pageFile?.parents?.[0]) {
		throw new Error(`Parent folder not found for page "${fileId}"`);
	}

	const parentId = getParentFolderId(fileId, files);
	const name = resolveImageFileName(file);
	const doUpload = deps?.uploadBinaryFile ?? uploadBinaryFile;
	const doSeedBlob = deps?.seedDriveBlobUrl ?? seedDriveBlobUrl;
	const doAppendToTree = deps?.appendToTree ?? appendToTree;

	const uploaded = (await doUpload({ file, parentId, name })) as IFile;
	doSeedBlob(uploaded.id, file);
	doAppendToTree(queryClient, uploaded);

	return {
		src: driveImageSrc(uploaded.id),
		altText: uploaded.name || name,
	};
}
