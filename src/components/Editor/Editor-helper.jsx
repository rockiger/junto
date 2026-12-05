//@ts-check

import FulcrumLogo from "components/FulcrumLogo";
import { updateFile } from "lib/gdrive";
import { getExtFromFileName, getTitleFromFile } from "lib/helper";

import { EXT } from "lib/constants";
import { putPage } from "lib/localDB";
import { setCachedPageContent } from "lib/pageContentCache";

/**
 *
 * @param {any[]} files
 * @return {any[]}
 */
export function convertFilesToAutocompletItems(files) {
	if (Array.isArray(files)) {
		const seen = new Set();
		const items = files
			.filter((file) => {
				const ext = getExtFromFileName(file.name);
				return ext === EXT && !seen.has(file.id) && seen.add(file.id);
			})
			.map((file) => {
				return {
					href: `/page/${file.id}`,
					id: file.id,
					icon: FulcrumLogo,
					name: getTitleFromFile(file),
				};
			});
		return items;
	}
	return [];
}

/**
 *
 * @param {string} initialValue
 * @param {string} localStorageId
 * @returns {void}
 */
export function initStorage(initialValue, localStorageId) {
	localStorage.setItem(localStorageId, initialValue);
}

/**
 * Saves the page content from `localStorage` to Google Drive and localDB when
 * it differs from `initialValue`.
 *
 * What: Uploads changed Markdown via `updateFile`, updates the RAM and Dexie
 * page caches, and returns `{ modifiedTime, savedToDrive }` so callers can
 * distinguish real Google Drive writes from skipped or offline-fallback saves.
 * Why: Prevents unchanged unmounts or failed offline saves from being reported
 * as completed Google Drive saves in activation analytics.
 * How: Compares `localStorage.getItem(fileId)` against `initialValue`, sets
 * `savedToDrive: true` only when `updateFile` resolves, and falls back to
 * local caching with `savedToDrive: false` on error.
 *
 * @param {string} fileId
 * @param {string} initialValue
 * @return {Promise<{ id?: string, modifiedTime: string | undefined, savedToDrive: boolean }>}
 */
export async function save(fileId, initialValue) {
	console.log("save()");
	const newValue = localStorage.getItem(fileId) || "";
	if (initialValue === newValue) {
		console.log("SAME SAME");
		return Promise.resolve({ modifiedTime: undefined, savedToDrive: false });
	}

	try {
		const fileDescription = await updateFile(fileId, newValue);
		const savedPage = {
			id: fileId,
			content: newValue,
			editedTime: String(fileDescription.modifiedTime),
			modifiedTime: String(fileDescription.modifiedTime),
		};
		setCachedPageContent(savedPage);
		await putPage(savedPage);
		console.log("save:", fileId);
		return { ...fileDescription, savedToDrive: true };
	} catch (err) {
		const date = new Date().toISOString();
		const fallbackPage = {
			id: fileId,
			content: newValue,
			editedTime: date,
			modifiedTime: date,
		};
		setCachedPageContent(fallbackPage);
		await putPage(fallbackPage);
		alert(
			`Couldn't save to Google Drive after refreshing your session.\nYour changes are stored locally in this browser. Try saving again in a moment, or reload the page if the problem continues.`,
		);
		console.log("save: Couldn't save file with id:", fileId);
		console.log("Error:", err);
		return { id: fileId, modifiedTime: date, savedToDrive: false };
	}
}

/** @param {import('types/app-state').IFile[]} items @param {string} id @param {Record<string, unknown>} change */
const updateModifiedTimeItem = (items, id, change) =>
	items.map((item) => {
		if (item.id === id) {
			return { ...item, ...change };
		} else {
			return item;
		}
	});

/**
 * @param {string} id
 * @param {string} modifiedByMeTime
 * @param {import('types/app-state').IFile[]} files
 * @param {function} setFiles
 * @param {import('types/app-state').IFile[]} initialFiles
 * @param {function} setInitialFiles
 */
export const updateModifiedTimeInGlobalState = (
	id,
	modifiedByMeTime,
	files,
	setFiles,
	initialFiles,
	setInitialFiles,
) => {
	const change = {
		modifiedByMeTime,
	};
	console.log(modifiedByMeTime);
	const newFiles = updateModifiedTimeItem(files, id, change);
	const newInitialFiles = updateModifiedTimeItem(initialFiles, id, change);
	setFiles(newFiles);
	setInitialFiles(newInitialFiles);
};
