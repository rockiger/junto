/**
 * Page-Menu-Hook für den „Rename wiki“-Eintrag samt Lazy-Dialog.
 *
 * Was: Liefert ein optionales Menü-Item und den dazugehörigen Dialog für
 * umbenennbare Wikis (ohne „My Wiki“).
 * Warum: Hält `PageMenu` schlank und lädt den Dialog erst bei Bedarf nach,
 * analog zu `useMovePageMenuItem`.
 * Wie: Ermittelt über `getRenamableWikiTarget`, ob die aktuelle Seite ein
 * umbenennbarer Wiki-Root ist, und öffnet bei Klick den lazy geladenen
 * `RenameWikiDialog`.
 */

import { getRenamableWikiTarget } from "lib/pages/renameWiki";
import { useFileTree, useRootFolderId } from "lib/query/files-queries";
import PencilOutlineIcon from "mdi-react/PencilOutlineIcon";
import { lazy, Suspense, useMemo, useState } from "react";

const LazyRenameWikiDialog = lazy(() =>
	import("./RenameWikiDialog").then((module) => ({
		default: module.RenameWikiDialog,
	})),
);

/**
 * Gibt den „Rename wiki“-Menüeintrag und das zugehörige Dialog-Element zurück.
 *
 * Was: Prüft für `fileId`, ob ein umbenennbares Wiki vorliegt, und verwaltet
 * den Open-State des Dialogs.
 * Warum: Normale Seiten, „My Wiki“ und Wikis ohne Ordner-Umbenennungsrechte
 * erhalten keinen Menüeintrag (`item: null`).
 * Wie: Bindet den Open-State an `openFor === fileId`, damit ein Seitenwechsel
 * den Dialog automatisch schließt.
 */
export function useRenameWikiMenuItem(fileId: string) {
	const { data: files = [] } = useFileTree();
	const rootFolderId = useRootFolderId();
	const [openFor, setOpenFor] = useState<string | null>(null);

	const target = useMemo(
		() => getRenamableWikiTarget(fileId, files, rootFolderId),
		[fileId, files, rootFolderId],
	);

	return {
		item: target
			? {
					key: "rename-wiki",
					name: "Rename wiki",
					icon: PencilOutlineIcon,
					handler: () => setOpenFor(fileId),
				}
			: null,
		dialog:
			openFor === fileId && target ? (
				<Suspense fallback={null}>
					<LazyRenameWikiDialog
						onClose={() => setOpenFor(null)}
						target={target}
					/>
				</Suspense>
			) : null,
	};
}
