import { OVERVIEW_NAME } from "lib/constants";
import type { IFile } from "types/app-state";

/**
 * Compares two optional sortable string values using the same ordering as
 * `lodash.sortBy` (defined values ascending, undefined values last).
 */
function compareSortKeys(
	a: string | undefined,
	b: string | undefined,
): number {
	if (a === b) return 0;
	if (a === undefined) return 1;
	if (b === undefined) return -1;
	return a < b ? -1 : 1;
}

/**
 * Returns wiki overview files that define a `properties.pageName`.
 */
export function filterWikis(files: IFile[]): IFile[] {
	return files.filter((file) => Boolean(file.properties?.pageName));
}

/**
 * Sorts wiki overview files either alphabetically by `pageName` or descending
 * by recency (`viewedByMeTime || modifiedTime`).
 *
 * What: Pure array sort without `lodash` or React component dependencies.
 * Why: Lets `SidebarSharedDrives` import wiki filtering/sorting without
 * dragging `WikiList` UI code into shared sidebar chunks.
 * How: Copies `files` and applies deterministic string key comparison.
 */
export function sortWikisBy(
	attr: "date" | "name" = "name",
	files: IFile[],
): IFile[] {
	if (attr === "name") {
		return [...files].sort((a, b) => {
			const keyA =
				typeof a.properties?.pageName === "string" && a.properties.pageName
					? a.properties.pageName
					: "My Wiki";
			const keyB =
				typeof b.properties?.pageName === "string" && b.properties.pageName
					? b.properties.pageName
					: "My Wiki";
			return compareSortKeys(keyA, keyB);
		});
	}
	return [...files]
		.sort((a, b) =>
			compareSortKeys(
				a.viewedByMeTime || a.modifiedTime,
				b.viewedByMeTime || b.modifiedTime,
			),
		)
		.reverse();
}

/**
 * Finds the overview file directly inside `rootFolderId`.
 */
export function getOverviewFile(
	files: IFile[],
	rootFolderId: string,
): IFile | null {
	return (
		files.find(
			(file) =>
				file.name === OVERVIEW_NAME && file.parents.includes(rootFolderId),
		) ?? null
	);
}
