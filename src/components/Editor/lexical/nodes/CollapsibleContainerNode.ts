/**
 * Lexical-Container-Node für aufklappbare `<details>`-Blöcke.
 *
 * Was: Repräsentiert das äußere `<details>`-Element und speichert dessen
 * persistenten Standard-/Öffnungszustand (`__open`).
 * Warum: Native `<details>`-Elemente bieten semantisches HTML, Tastatur- und
 * Screenreader-Unterstützung sowie direkte Kompatibilität zu Markdown-Viewern.
 * Wie: Im Edit-Modus wird `__open` über `data-default-open` ausgewiesen, während
 * das DOM frei zum Bearbeiten aufgeklappt bleiben kann; im Read-Only-Modus
 * synchronisiert `updateDOM` das native `dom.open`-Attribut direkt mit `__open`.
 */

import { addClassNamesToElement } from "@lexical/utils";
import {
	$applyNodeReplacement,
	type DOMConversionMap,
	type DOMConversionOutput,
	type DOMExportOutput,
	type EditorConfig,
	ElementNode,
	type LexicalEditor,
	type LexicalNode,
	type LexicalUpdateJSON,
	type NodeKey,
	type SerializedElementNode,
	type Spread,
} from "lexical";

export type SerializedCollapsibleContainerNode = Spread<
	{
		open: boolean;
	},
	SerializedElementNode
>;

/**
 * Konvertiert ein eingefügtes HTML-`<details>`-Element in einen `CollapsibleContainerNode`.
 *
 * Was: Liest das `open`-Attribut des DOM-Elements aus und erzeugt den passenden Node.
 * Warum: Ermöglicht sauberes Einfügen (Copy & Paste) bestehender `<details>`-Strukturen.
 */
function $convertDetailsElement(
	domNode: HTMLDetailsElement,
): DOMConversionOutput | null {
	const isOpen = domNode.open !== undefined ? domNode.open : true;
	const node = $createCollapsibleContainerNode(isOpen);
	return { node };
}

/**
 * ElementNode für `<details>` mit persistierbarem `open`-Default-State.
 */
export class CollapsibleContainerNode extends ElementNode {
	__open: boolean;

	constructor(open: boolean, key?: NodeKey) {
		super(key);
		this.__open = open;
	}

	static getType(): string {
		return "collapsible-container";
	}

	static clone(node: CollapsibleContainerNode): CollapsibleContainerNode {
		return new CollapsibleContainerNode(node.__open, node.__key);
	}

	createDOM(config: EditorConfig, editor: LexicalEditor): HTMLElement {
		const dom = document.createElement("details");
		// Im Edit-Modus initial offen halten, damit Inhalt direkt bearbeitbar bleibt;
		// im Read-Only-Modus zählt der gespeicherte Zustand.
		dom.open = editor.isEditable() ? true : this.__open;
		dom.setAttribute("data-default-open", this.__open ? "true" : "false");
		if (typeof config.theme.collapsibleContainer === "string") {
			addClassNamesToElement(dom, config.theme.collapsibleContainer);
		}
		return dom;
	}

	updateDOM(prevNode: this, dom: HTMLDetailsElement): boolean {
		if (prevNode.__open !== this.__open) {
			dom.setAttribute("data-default-open", this.__open ? "true" : "false");
			// Im Read-Only-Modus spiegelt das DOM direkt den gespeicherten Zustand.
			// Im Edit-Modus darf ein Wechsel des Default-States den Bereich nicht
			// unter dem Cursor zuklappen.
			if (!dom.isContentEditable) {
				dom.open = this.__open;
			}
		}
		return false;
	}

	static importDOM(): DOMConversionMap<HTMLDetailsElement> | null {
		return {
			details: () => ({
				conversion: $convertDetailsElement,
				priority: 1,
			}),
		};
	}

	static importJSON(
		serializedNode: SerializedCollapsibleContainerNode,
	): CollapsibleContainerNode {
		return $createCollapsibleContainerNode(serializedNode.open).updateFromJSON(
			serializedNode,
		);
	}

	updateFromJSON(
		serializedNode: LexicalUpdateJSON<SerializedCollapsibleContainerNode>,
	): this {
		return super.updateFromJSON(serializedNode).setOpen(serializedNode.open);
	}

	exportDOM(): DOMExportOutput {
		const element = document.createElement("details");
		if (this.__open) {
			element.setAttribute("open", "");
		}
		return { element };
	}

	exportJSON(): SerializedCollapsibleContainerNode {
		return {
			...super.exportJSON(),
			open: this.__open,
		};
	}

	isShadowRoot(): boolean {
		return true;
	}

	canBeEmpty(): boolean {
		return false;
	}

	/** Liefert den gespeicherten Default-/Öffnungszustand (`<details open>`). */
	getOpen(): boolean {
		return this.getLatest().__open;
	}

	/** Setzt den gespeicherten Default-/Öffnungszustand (`<details open>`). */
	setOpen(open: boolean): this {
		const writable = this.getWritable();
		writable.__open = open;
		return writable;
	}

	/** Kehrt den gespeicherten Default-/Öffnungszustand um. */
	toggleOpen(): this {
		return this.setOpen(!this.getOpen());
	}
}

/**
 * Erzeugt einen neuen `CollapsibleContainerNode`.
 *
 * @param isOpen Ob das `<details>`-Element standardmäßig aufgeklappt gespeichert wird.
 */
export function $createCollapsibleContainerNode(
	isOpen = false,
): CollapsibleContainerNode {
	return $applyNodeReplacement(new CollapsibleContainerNode(isOpen));
}

/** Type Guard für `CollapsibleContainerNode`. */
export function $isCollapsibleContainerNode(
	node: LexicalNode | null | undefined,
): node is CollapsibleContainerNode {
	return node instanceof CollapsibleContainerNode;
}
