/**
 * Lexical-Node für den ausklappbaren Inhaltsbereich innerhalb eines `<details>`-Blocks.
 *
 * Was: Bildet das innere `<div>` unterhalb von `<summary>` ab, das beliebige
 * Block-Elemente (Absätze, Überschriften, Listen, Code, Tabellen, Bilder, Embeds) aufnimmt.
 * Warum: Als eigene Shadow-Root bleibt Block-Formatierung (Toolbar, Slash-Menü, Listen)
 * im Inneren voll funktionsfähig, ohne das umschließende `<details>` zu beschädigen.
 * Wie: Erzeugt ein `<div data-lexical-collapsible-content="true">` mit Theme-Klasse.
 */

import { addClassNamesToElement } from "@lexical/utils";
import {
	$applyNodeReplacement,
	type DOMConversionMap,
	type DOMConversionOutput,
	type DOMExportOutput,
	type EditorConfig,
	ElementNode,
	type LexicalNode,
	type SerializedElementNode,
} from "lexical";

export type SerializedCollapsibleContentNode = SerializedElementNode;

function $convertCollapsibleContentElement(): DOMConversionOutput | null {
	return { node: $createCollapsibleContentNode() };
}

/**
 * Shadow-Root-ElementNode für den Inhaltsbereich eines `<details>`-Blocks.
 */
export class CollapsibleContentNode extends ElementNode {
	static getType(): string {
		return "collapsible-content";
	}

	static clone(node: CollapsibleContentNode): CollapsibleContentNode {
		return new CollapsibleContentNode(node.__key);
	}

	createDOM(config: EditorConfig): HTMLElement {
		const dom = document.createElement("div");
		dom.setAttribute("data-lexical-collapsible-content", "true");
		if (typeof config.theme.collapsibleContent === "string") {
			addClassNamesToElement(dom, config.theme.collapsibleContent);
		}
		return dom;
	}

	updateDOM(): boolean {
		return false;
	}

	static importDOM(): DOMConversionMap | null {
		return {
			div: (domNode: HTMLElement) => {
				if (!domNode.hasAttribute("data-lexical-collapsible-content")) {
					return null;
				}
				return {
					conversion: $convertCollapsibleContentElement,
					priority: 2,
				};
			},
		};
	}

	static importJSON(
		serializedNode: SerializedCollapsibleContentNode,
	): CollapsibleContentNode {
		return $createCollapsibleContentNode().updateFromJSON(serializedNode);
	}

	exportDOM(): DOMExportOutput {
		const element = document.createElement("div");
		element.setAttribute("data-lexical-collapsible-content", "true");
		return { element };
	}

	isShadowRoot(): boolean {
		return true;
	}

	canBeEmpty(): boolean {
		return false;
	}
}

/** Erzeugt einen neuen `CollapsibleContentNode`. */
export function $createCollapsibleContentNode(): CollapsibleContentNode {
	return $applyNodeReplacement(new CollapsibleContentNode());
}

/** Type Guard für `CollapsibleContentNode`. */
export function $isCollapsibleContentNode(
	node: LexicalNode | null | undefined,
): node is CollapsibleContentNode {
	return node instanceof CollapsibleContentNode;
}
