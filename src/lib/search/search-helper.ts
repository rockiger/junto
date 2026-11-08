import { EXT } from "lib/constants";
import { isArchived } from "lib/helper";
import type { IFile } from "types/app-state";

const FOLDER_MIME = "application/vnd.google-apps.folder";

export function isWikiPageForSearch(file: IFile): boolean {
	if (file.trashed) {
		return false;
	}
	if (file.mimeType === FOLDER_MIME) {
		return false;
	}
	const { name } = file;
	if (name.endsWith(EXT)) {
		return true;
	}
	if (name.endsWith(".mdf")) {
		return true;
	}
	return false;
}

/**
 * Wiki-Seite für die Vorschlagsliste unter dem Suchfeld.
 * Archivierte Seiten bleiben suchbar, sollen dort aber nicht auftauchen.
 */
export function isSearchSuggestionFile(file: IFile): boolean {
	return isWikiPageForSearch(file) && !isArchived(file);
}

/** Drive-backed file list filtered to searchable wiki pages (post-query). */
export function filterSearchResultFiles(files: IFile[]): IFile[] {
	return files.filter(isWikiPageForSearch);
}

export function normalizeSearchQueryParam(q: unknown): string {
	if (typeof q !== "string") {
		return "";
	}
	return q;
}
