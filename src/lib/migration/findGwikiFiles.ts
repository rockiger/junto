import type { IFile } from "types/app-state";

export const GWIKI_EXT = /\.gwiki$/i;

/**
 * Finds legacy Slate `.gwiki` files that still need one-time Markdown migration.
 *
 * What: Filters non-trashed non-folder Drive files ending with `.gwiki`.
 * Why: Keeping this lightweight detector separate from `migrateGwikiFiles.js`
 * lets `postSignInInit.ts` load the heavy `slateToMarkdown.mjs` converter
 * dynamically only when legacy `.gwiki` files actually exist.
 * How: Pure array filter with zero external runtime dependencies.
 */
export function findGwikiFiles(files: IFile[]): IFile[] {
	if (!Array.isArray(files)) return [];
	return files.filter(
		(file) =>
			!file.trashed &&
			file.mimeType !== "application/vnd.google-apps.folder" &&
			GWIKI_EXT.test(file.name),
	);
}
