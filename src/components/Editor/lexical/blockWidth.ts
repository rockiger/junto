/**
 * Eigene Breite eines Blocks, unabhängig von der Seite.
 *
 * Solange niemand eine Breite wählt, gibt es keinen BlockWidthNode:
 * Text, Überschriften, Zitate, Listen und Code folgen der Seitenbreite.
 * Tabellen, Bilder, Layouts und Zeichnungen bleiben so breit wie der Editor.
 *
 * Eine abweichende Wahl legt eine Hülle um den obersten Block. Die gleiche
 * Wahl wie die natürliche Breite entfernt die Hülle wieder, damit das
 * Markdown kein überflüssiges `:::width` behält.
 *
 * Die Funktionen laufen nur innerhalb von editor.read() oder editor.update().
 */
import type { LexicalNode, NodeKey } from "lexical";
import { PAGE_WIDTH_FULL, type PageWidth } from "../../../lib/pageWidth";
import {
	$createBlockWidthNode,
	$isBlockWidthNode,
} from "./nodes/BlockWidthNode";

const FULL_BY_DEFAULT = new Set([
	"table",
	"image",
	"layout-container",
	"excalidraw",
	"collapsible-container",
]);

function $contentNodes(node: LexicalNode): LexicalNode[] {
	return $isBlockWidthNode(node) ? node.getChildren() : [node];
}

/** Breite, die der Block hätte, wenn keine Hülle darum liegt. */
export function $naturalBlockWidth(
	node: LexicalNode,
	pageWidth: PageWidth,
): PageWidth {
	const content = $contentNodes(node);
	if (
		content.length > 0 &&
		content.every((child) => FULL_BY_DEFAULT.has(child.getType()))
	) {
		return PAGE_WIDTH_FULL;
	}
	return pageWidth;
}

/** Angezeigte Breite: die Hülle, sonst die natürliche Breite. */
export function $effectiveBlockWidth(
	node: LexicalNode,
	pageWidth: PageWidth,
): PageWidth {
	const top = node.getTopLevelElement() ?? node;
	if ($isBlockWidthNode(top)) return top.getWidth();
	return $naturalBlockWidth(top, pageWidth);
}

export function $setBlockWidth(
	node: LexicalNode,
	width: PageWidth,
	pageWidth: PageWidth,
): NodeKey | null {
	const top = node.getTopLevelElement() ?? node;
	if ($isBlockWidthNode(top)) {
		if (width === $naturalBlockWidth(top, pageWidth)) {
			// Kinder vor die Hülle schieben und die Hülle löschen. Der erste
			// Key bleibt die Schaltfläche, die an diesem Block hängt.
			const children = top.getChildren();
			const first = children[0];
			for (const child of children) {
				top.insertBefore(child);
			}
			top.remove();
			return first?.getKey() ?? null;
		}
		top.setWidth(width);
		return top.getKey();
	}

	if (width === $naturalBlockWidth(top, pageWidth)) return top.getKey();

	const frame = $createBlockWidthNode(width);
	top.insertBefore(frame);
	frame.append(top);
	return frame.getKey();
}
