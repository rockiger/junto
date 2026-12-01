/**
 * Lexical-DecoratorNode für eingebettete Web-Inhalte (YouTube, X.com, Instagram, …).
 *
 * Was: Speichert die Original-URL als Block-DecoratorNode und delegiert das
 * plattformspezifische Rendering per `React.lazy` an `EmbedComponent`.
 * Warum: Durch das Speichern der unveränderten Original-URL bleibt der
 * Markdown-Roundtrip (`::: embed <url>\n:::`) byte-idempotent und unabhängig von
 * zukünftigen Änderungen an Embed-URLs der Drittanbieter.
 * Wie: Folgt dem Muster von `MermaidNode` und `ChildrenDisplayNode` mit vollständiger
 * JSON- und DOM-Serialisierung.
 */

import {
	$applyNodeReplacement,
	DecoratorNode,
	type DOMConversionMap,
	type DOMConversionOutput,
	type DOMExportOutput,
	type EditorConfig,
	type LexicalNode,
	type NodeKey,
	type SerializedLexicalNode,
	type Spread,
} from "lexical";
import { type JSX, lazy, Suspense } from "react";

const EmbedComponent = lazy(() => import("./EmbedComponent"));

export type SerializedEmbedNode = Spread<
	{
		url: string;
	},
	SerializedLexicalNode
>;

/**
 * Block-Node für externe Embeds.
 */
export class EmbedNode extends DecoratorNode<JSX.Element> {
	__url: string;

	static getType(): string {
		return "embed";
	}

	static clone(node: EmbedNode): EmbedNode {
		return new EmbedNode(node.__url, node.__key);
	}

	static importJSON(serializedNode: SerializedEmbedNode): EmbedNode {
		return $createEmbedNode({
			url: serializedNode.url,
		}).updateFromJSON(serializedNode);
	}

	constructor(url: string, key?: NodeKey) {
		super(key);
		this.__url = url;
	}

	exportJSON(): SerializedEmbedNode {
		return {
			...super.exportJSON(),
			type: "embed",
			url: this.__url,
			version: 1,
		};
	}

	exportDOM(): DOMExportOutput {
		const element = document.createElement("div");
		element.setAttribute("data-lexical-embed", "true");
		element.setAttribute("data-embed-url", this.__url);
		const anchor = document.createElement("a");
		anchor.href = this.__url;
		anchor.textContent = this.__url;
		element.append(anchor);
		return { element };
	}

	static importDOM(): DOMConversionMap | null {
		return {
			div: (domNode: HTMLElement) => {
				if (!domNode.hasAttribute("data-lexical-embed")) {
					return null;
				}
				return {
					conversion: (element: HTMLElement): DOMConversionOutput | null => {
						const url =
							element.getAttribute("data-embed-url") ??
							element.querySelector("a")?.getAttribute("href");
						if (!url) return null;
						return { node: $createEmbedNode({ url }) };
					},
					priority: 2,
				};
			},
		};
	}

	createDOM(config: EditorConfig): HTMLElement {
		const element = document.createElement("div");
		const className = config.theme.embed;
		if (className !== undefined) {
			element.className = className;
		}
		element.setAttribute("data-lexical-embed", "true");
		return element;
	}

	updateDOM(): false {
		return false;
	}

	isInline(): boolean {
		return false;
	}

	/** Liefert die gespeicherte Original-URL des Embeds. */
	getUrl(): string {
		return this.getLatest().__url;
	}

	/** Aktualisiert die gespeicherte URL des Embeds. */
	setUrl(url: string): void {
		const writable = this.getWritable();
		writable.__url = url;
	}

	decorate(): JSX.Element {
		return (
			<Suspense fallback={null}>
				<EmbedComponent nodeKey={this.getKey()} url={this.__url} />
			</Suspense>
		);
	}
}

/** Erzeugt einen neuen `EmbedNode` für die angegebene URL. */
export function $createEmbedNode({
	url,
	key,
}: {
	url: string;
	key?: NodeKey;
}): EmbedNode {
	return $applyNodeReplacement(new EmbedNode(url, key));
}

/** Type Guard für `EmbedNode`. */
export function $isEmbedNode(
	node: LexicalNode | null | undefined,
): node is EmbedNode {
	return node instanceof EmbedNode;
}
