import type { IFile } from "../../../types/app-state";

export interface ChildPage {
	id: string;
	title: string;
	children: ChildPage[];
}

/**
 * Baut aus den direkten Kindern einer Seite den ganzen Baum darunter.
 * `listChildren` ist in der App `getChildren`: der Ordner einer Seite
 * trägt ihre ID. `seen` bricht Zyklen ab. Die Sortierung nutzt den
 * angezeigten Titel und verändert die übergebenen Arrays nicht.
 */
export function buildChildPageTree(
	page: IFile | undefined,
	listChildren: (parent: IFile) => IFile[],
	titleOf: (file: IFile) => string,
): ChildPage[] {
	if (!page) return [];
	return collectChildPages(page, listChildren, titleOf, new Set([page.id]));
}

function collectChildPages(
	parent: IFile,
	listChildren: (parent: IFile) => IFile[],
	titleOf: (file: IFile) => string,
	seen: Set<string>,
): ChildPage[] {
	const children = listChildren(parent)
		.filter((file) => !seen.has(file.id))
		.map((file) => ({ file, title: titleOf(file) }))
		.sort((a, b) =>
			a.title.localeCompare(b.title, undefined, { sensitivity: "base" }),
		);

	return children.map(({ file, title }) => {
		seen.add(file.id);
		return {
			children: collectChildPages(file, listChildren, titleOf, seen),
			id: file.id,
			title,
		};
	});
}
