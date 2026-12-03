import { EMPTYVALUE, UNTITLEDFILE } from "lib/constants";
import {
	createMarkdownFile,
	createNewWiki as createNewWikiBase,
	listFilesChunked,
	updateMetadata as updateMetadataBase,
} from "lib/gdrive";
import { setCachedPageContent } from "lib/pageContentStore";
import {
	appendToTree,
	patchFileCaches,
	setFileTree,
} from "lib/query/files-cache";
import { queryClient } from "lib/query/query-client";
import { setAppState } from "store/app-store";
import type { IFile, SimpleMap } from "types/app-state";

/**
 * Silently update the the files metadata for the current state.
 * @return {Promise|void}
 */
export const backgroundUpdateFiles = async () => {
	setAppState({ backgroundUpdate: true });
	try {
		const files = await listFilesChunked("");
		setFileTree(queryClient, files);
		setAppState({ backgroundUpdate: false });
	} catch (err: unknown) {
		setAppState({ backgroundUpdate: false });
		const message = err instanceof Error ? err.message : String(err);
		alert(`Couldn't update files: ${message}`);
		console.log({ err });
	}
};

/**
 * Creates a new wiki Markdown file in a single Google Drive request and seeds
 * both the query tree and page content caches so the target route renders
 * immediately without downloading the new file back from Drive.
 *
 * What: Calls `createMarkdownFile` (empty create or multipart upload), appends
 * the returned Drive file metadata to TanStack Query, warms `pageContentStore`
 * synchronously, and persists the page to `localDB` in the background.
 * Why: Removes the redundant `PATCH ""` / second upload roundtrip and avoids a
 * cold `downloadFile` spinner right after navigating to the newly created page.
 * How: Uses `setCachedPageContent` for instant 0 ms RAM availability and
 * dynamically imports `lib/pagePrefetch` (`persistSeededPage`) so Dexie stays
 * out of the root `index` chunk.
 *
 * @param fileName Target Drive file name (including `.md` extension).
 * @param fileParentId Parent folder ID in Google Drive.
 * @param fileContent Initial Markdown body (`""` for blank subpages).
 * @param pageNameProperty Optional `properties.pageName` for wiki overview pages.
 * @returns The created Google Drive file ID, or `undefined` on failure.
 */
export const createFile = async (
	fileName: string = UNTITLEDFILE,
	fileParentId: string = "",
	fileContent: string = EMPTYVALUE,
	pageNameProperty: string = "",
): Promise<string | undefined> => {
	try {
		const content = typeof fileContent === "string" ? fileContent : "";
		const result = (await createMarkdownFile({
			name: fileName,
			parentId: fileParentId,
			content,
			pageName: pageNameProperty,
		})) as IFile | undefined;
		if (!result?.id) {
			setAppState({ isCreatingNewFile: false });
			return undefined;
		}
		console.log({ result });

		const modifiedTime = result.modifiedTime ?? new Date().toISOString();
		const seededPage = {
			id: result.id,
			content,
			editedTime: modifiedTime,
			modifiedTime,
		};
		setCachedPageContent(seededPage);
		void import("lib/pagePrefetch")
			.then(({ persistSeededPage }) => persistSeededPage(seededPage))
			.catch(() => {
				// Background persistence is best-effort; RAM cache already holds the page.
			});

		appendToTree(queryClient, result);
		setAppState({
			backgroundUpdate: true,
			isCreatingNewFile: false,
		});
		return result.id;
	} catch (err) {
		setAppState({ isCreatingNewFile: false });
		console.log(err);
		return undefined;
	}
};

/**
 * @typedef CreateNewWikiParams
 * @property {string} [name]
 * @property {string|null} [parentId]
 * @property {boolean} [supportsAllDrives]
 * @property {string} [description]
 * @property {boolean} [isWikiRoot]
 */
/**
 * Creates a new (wiki) folder in the base directory
 * Updates the query cache.
 *
 * @method createNewWiki
 * @param {CreateNewWikiParams} [opts]
 * @return {string} An id of the created file
 * a file description: {driveId, driveVersion, name, ifid}
 */
export const createNewWiki = async (opts: {
	name?: string;
	parentId?: string | null;
	supportsAllDrives?: boolean;
	description?: string;
	isWikiRoot?: boolean;
}) => {
	try {
		const result = await createNewWikiBase(opts);
		console.log({ newWikiResult: result });
		const file = result as IFile;
		appendToTree(queryClient, file);
		return file.id;
	} catch (err) {
		setAppState({ isCreatingNewFile: false });
		console.log(err);
	}
};

/**
 * Changes the metadata of the given file in the query cache and on Google Drive.
 * Updates the cache optimistically and after the promise is finished.
 *
 * @method updateMetadata
 * @param {String} driveId Google Drive file identifier
 * @param {object} metadata New metadata of that filethat will be displayed in drive
 * @return {Promise|void}
 */
export const updateMetadata = async (
	fileId: string,
	metadata: SimpleMap,
	doBackgroundUpdate = false,
) => {
	patchFileCaches(queryClient, metadata, fileId);
	await updateMetadataBase(fileId, metadata);
	if (doBackgroundUpdate) await backgroundUpdateFiles();
};
