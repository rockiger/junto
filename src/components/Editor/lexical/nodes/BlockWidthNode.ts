import { addClassNamesToElement } from "@lexical/utils";
import {
	type DOMConversionMap,
	type DOMConversionOutput,
	type DOMExportOutput,
	type EditorConfig,
	ElementNode,
	type LexicalNode,
	type LexicalUpdateJSON,
	type NodeKey,
	type SerializedElementNode,
	type Spread,
} from "lexical";
import { isPageWidth, type PageWidth } from "../../../../lib/pageWidth";

/**
 * Hülle um einen Block mit eigener Breite.
 *
 * Im DOM ein `div.lexical-block-width` mit `data-block-width`. Die innere
 * Zeile ist dann kein direktes Kind von `.lexical-content` mehr, deshalb
 * gilt die Seitenspalte nicht und die Regel in Lexical.css übernimmt.
 *
 * Gespeichert wird das nicht als JSON, sondern als Markdown-Fence in
 * transformers.jsx: `:::width wide` … `:::endwidth`. Das Ende heißt nicht
 * `:::`, weil Layouts und Zeichnungen selbst mit `:::` schließen.
 */
export type SerializedBlockWidthNode = Spread<
	{
		width: PageWidth;
	},
	SerializedElementNode
>;

function $convertBlockWidthElement(domNode: HTMLElement): DOMConversionOutput {
	const width = domNode.getAttribute("data-block-width") ?? "";
	return {
		node: $createBlockWidthNode(isPageWidth(width) ? width : "wide"),
	};
}

export class BlockWidthNode extends ElementNode {
	__width: PageWidth;

	constructor(width: PageWidth, key?: NodeKey) {
		super(key);
		this.__width = width;
	}

	static getType(): string {
		return "block-width";
	}

	static clone(node: BlockWidthNode): BlockWidthNode {
		return new BlockWidthNode(node.__width, node.__key);
	}

	createDOM(_config: EditorConfig): HTMLElement {
		const dom = document.createElement("div");
		this.applyWidth(dom);
		return dom;
	}

	updateDOM(prevNode: this, dom: HTMLElement): boolean {
		if (prevNode.__width !== this.__width) {
			dom.setAttribute("data-block-width", this.__width);
		}
		return false;
	}

	exportDOM(): DOMExportOutput {
		const element = document.createElement("div");
		this.applyWidth(element);
		return { element };
	}

	static importJSON(json: SerializedBlockWidthNode): BlockWidthNode {
		const width = isPageWidth(json.width) ? json.width : "wide";
		return $createBlockWidthNode(width).updateFromJSON(json);
	}

	static importDOM(): DOMConversionMap | null {
		return {
			div: (domNode: HTMLElement) => {
				if (!domNode.hasAttribute("data-block-width")) return null;
				return {
					conversion: $convertBlockWidthElement,
					priority: 1,
				};
			},
		};
	}

	updateFromJSON(
		serializedNode: LexicalUpdateJSON<SerializedBlockWidthNode>,
	): this {
		const width = isPageWidth(serializedNode.width)
			? serializedNode.width
			: this.__width;
		return super.updateFromJSON(serializedNode).setWidth(width);
	}

	exportJSON(): SerializedBlockWidthNode {
		return {
			...super.exportJSON(),
			width: this.__width,
		};
	}

	getWidth(): PageWidth {
		return this.getLatest().__width;
	}

	setWidth(width: PageWidth): this {
		const self = this.getWritable();
		self.__width = width;
		return self;
	}

	canBeEmpty(): boolean {
		return false;
	}

	private applyWidth(dom: HTMLElement) {
		addClassNamesToElement(dom, "lexical-block-width");
		dom.setAttribute("data-block-width", this.__width);
	}
}

export function $createBlockWidthNode(width: PageWidth): BlockWidthNode {
	return new BlockWidthNode(width);
}

export function $isBlockWidthNode(
	node: LexicalNode | null | undefined,
): node is BlockWidthNode {
	return node instanceof BlockWidthNode;
}
