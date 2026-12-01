/**
 * Lexical-Node für das `<summary>`-Element eines aufklappbaren `<details>`-Blocks.
 *
 * Was: Bildet die klickbare und editierbare Titelzeile eines `<details>`-Elements ab.
 * Warum: Semantisches `<summary>` sorgt für nativen Browser-Toggle im Read-Only-Modus
 * und barrierefreie Tastaturbedienung, während eigene Enter-/Backspace-Regeln eine
 * flüssige Bearbeitung im Editor ermöglichen.
 * Wie: Leitet `Enter` direkt in den Inhaltsbereich weiter (statt `<summary>` zu teilen)
 * und löst bei `Backspace` am Anfang eines leeren Titels den Container sauber auf.
 */

import { addClassNamesToElement } from "@lexical/utils";
import {
	$applyNodeReplacement,
	$createParagraphNode,
	type DOMConversionMap,
	type DOMConversionOutput,
	type DOMExportOutput,
	type EditorConfig,
	ElementNode,
	type LexicalEditor,
	type LexicalNode,
	type RangeSelection,
	type SerializedElementNode,
} from "lexical";
import { $isCollapsibleContainerNode } from "./CollapsibleContainerNode";
import { $isCollapsibleContentNode } from "./CollapsibleContentNode";

export type SerializedCollapsibleTitleNode = SerializedElementNode;

function $convertSummaryElement(): DOMConversionOutput | null {
	return { node: $createCollapsibleTitleNode() };
}

/**
 * ElementNode für `<summary>` innerhalb von `CollapsibleContainerNode`.
 */
export class CollapsibleTitleNode extends ElementNode {
	static getType(): string {
		return "collapsible-title";
	}

	static clone(node: CollapsibleTitleNode): CollapsibleTitleNode {
		return new CollapsibleTitleNode(node.__key);
	}

	createDOM(config: EditorConfig, _editor: LexicalEditor): HTMLElement {
		const dom = document.createElement("summary");
		if (typeof config.theme.collapsibleTitle === "string") {
			addClassNamesToElement(dom, config.theme.collapsibleTitle);
		}
		return dom;
	}

	updateDOM(): boolean {
		return false;
	}

	static importDOM(): DOMConversionMap | null {
		return {
			summary: () => ({
				conversion: $convertSummaryElement,
				priority: 1,
			}),
		};
	}

	static importJSON(
		serializedNode: SerializedCollapsibleTitleNode,
	): CollapsibleTitleNode {
		return $createCollapsibleTitleNode().updateFromJSON(serializedNode);
	}

	exportDOM(): DOMExportOutput {
		const element = document.createElement("summary");
		return { element };
	}

	/**
	 * Verhindert das Aufspalten von `<summary>` bei Enter und springt in den Inhalt.
	 *
	 * Was: Bewegt den Cursor in den ersten Block des zugehörigen `CollapsibleContentNode`
	 * (oder fügt bei Bedarf einen Absatz nach dem Container ein).
	 * Warum: Ein `<details>` darf genau ein `<summary>` haben; Enter nach dem Titel
	 * soll intuitiv in den Inhaltsbereich wechseln.
	 */
	insertNewAfter(_selection: RangeSelection, restoreSelection = true) {
		const containerNode = this.getParentOrThrow();
		if (!$isCollapsibleContainerNode(containerNode)) {
			throw new Error(
				"CollapsibleTitleNode expects to be child of CollapsibleContainerNode",
			);
		}

		const contentNode = this.getNextSibling();
		if ($isCollapsibleContentNode(contentNode)) {
			const firstChild = contentNode.getFirstChild();
			if (firstChild !== null) {
				firstChild.selectStart();
				return null;
			}
			const paragraph = $createParagraphNode();
			contentNode.append(paragraph);
			paragraph.select();
			return paragraph;
		}

		const paragraph = $createParagraphNode();
		containerNode.insertAfter(paragraph, restoreSelection);
		return paragraph;
	}

	/**
	 * Löst den `<details>`-Block auf, wenn am Anfang eines leeren Titels Backspace gedrückt wird.
	 *
	 * Was: Überführt vorhandenen Inhalt als normale Blöcke in den Elternkontext und
	 * entfernt die Hülle (oder ersetzt einen komplett leeren Block durch einen Absatz).
	 * Warum: Ermöglicht natürliches Entfernen eines versehentlich angelegten `<details>`-Blocks.
	 */
	collapseAtStart(): boolean {
		const containerNode = this.getParent();
		if (!$isCollapsibleContainerNode(containerNode)) {
			return false;
		}

		const titleChildren = this.getChildren();
		const contentNode = this.getNextSibling();

		const titleParagraph = $createParagraphNode();
		for (const child of titleChildren) {
			titleParagraph.append(child);
		}
		containerNode.insertBefore(titleParagraph);

		if ($isCollapsibleContentNode(contentNode)) {
			const contentChildren = contentNode.getChildren();
			const hasNonEmptyContent = contentChildren.some(
				(child) => child.getTextContent().trim().length > 0,
			);
			if (hasNonEmptyContent) {
				for (const child of contentChildren) {
					containerNode.insertBefore(child);
				}
			}
		}

		containerNode.remove();
		titleParagraph.selectStart();
		return true;
	}
}

/** Erzeugt einen neuen `CollapsibleTitleNode`. */
export function $createCollapsibleTitleNode(): CollapsibleTitleNode {
	return $applyNodeReplacement(new CollapsibleTitleNode());
}

/** Type Guard für `CollapsibleTitleNode`. */
export function $isCollapsibleTitleNode(
	node: LexicalNode | null | undefined,
): node is CollapsibleTitleNode {
	return node instanceof CollapsibleTitleNode;
}
