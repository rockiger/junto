import { useLexicalEditable } from "@lexical/react/useLexicalEditable";
import { getChildren } from "components/Page/Breadcrumbs/Breadcrumbs-helper";
import { getTitleFromFile } from "lib/helper";
import { useFileTree } from "lib/query/files-queries";
import type { IFile } from "types/app-state";
import { buildChildPageTree, type ChildPage } from "../childPageTree";
import { useExcalidrawEditor } from "../lib/ExcalidrawEditorContext";

/**
 * Live-Liste der Seiten unter der Seite, in der dieser Block steht.
 * Links sind normale Anker, damit die Wiki-Navigation sie auch im
 * Editmodus öffnet und nicht der Link-Dialog.
 */
export default function ChildrenDisplayComponent() {
	const isEditable = useLexicalEditable();
	const { fileId } = useExcalidrawEditor();
	const { data } = useFileTree();
	const files = (data ?? []) as IFile[];
	const page = files.find((file) => file.id === fileId);
	const tree = buildChildPageTree(
		page,
		(parent) => getChildren(parent, files),
		getTitleFromFile,
	);

	if (tree.length === 0) {
		if (!isEditable) return null;
		return <p className="lexical-children-display-empty">No child pages</p>;
	}

	return <ChildPageList pages={tree} />;
}

function ChildPageList({ pages }: { pages: ChildPage[] }) {
	return (
		<ul>
			{pages.map((page) => (
				<li key={page.id}>
					<a href={`/page/${page.id}`}>{page.title}</a>
					{page.children.length > 0 && (
						<ChildPageList pages={page.children} />
					)}
				</li>
			))}
		</ul>
	);
}
