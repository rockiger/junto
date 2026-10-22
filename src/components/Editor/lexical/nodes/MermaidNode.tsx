import {
	$applyNodeReplacement,
	DecoratorNode,
	type DOMExportOutput,
	type EditorConfig,
	type LexicalNode,
	type NodeKey,
	type SerializedLexicalNode,
	type Spread,
} from "lexical";
import { type JSX, lazy, Suspense } from "react";

const MermaidComponent = lazy(() => import("./MermaidComponent"));

export type SerializedMermaidNode = Spread<
	{
		code: string;
		fence?: string;
	},
	SerializedLexicalNode
>;

/**
 * Diagramm aus einem ```mermaid-Fence.
 * `code` ist der Quelltext zwischen den Fences, unverändert, damit der
 * Markdown-Roundtrip byte-identisch bleibt. Gezeichnet wird erst in der UI.
 */
export class MermaidNode extends DecoratorNode<JSX.Element> {
	__code: string;
	__fence: string;

	static getType(): string {
		return "mermaid";
	}

	static clone(node: MermaidNode): MermaidNode {
		return new MermaidNode(node.__code, node.__fence, node.__key);
	}

	static importJSON(serializedNode: SerializedMermaidNode): MermaidNode {
		return $createMermaidNode({
			code: serializedNode.code,
			fence: serializedNode.fence,
		}).updateFromJSON(serializedNode);
	}

	constructor(code: string, fence = "```", key?: NodeKey) {
		super(key);
		this.__code = code;
		this.__fence = fence;
	}

	exportJSON(): SerializedMermaidNode {
		return {
			...super.exportJSON(),
			code: this.__code,
			fence: this.__fence,
			type: "mermaid",
			version: 1,
		};
	}

	exportDOM(): DOMExportOutput {
		const element = document.createElement("div");
		element.setAttribute("data-lexical-mermaid", "true");
		const pre = document.createElement("pre");
		pre.textContent = this.__code;
		element.append(pre);
		return { element };
	}

	createDOM(config: EditorConfig): HTMLElement {
		const element = document.createElement("div");
		const className = config.theme.mermaid;
		if (className !== undefined) {
			element.className = className;
		}
		return element;
	}

	updateDOM(): false {
		return false;
	}

	isInline(): boolean {
		return false;
	}

	getCode(): string {
		return this.__code;
	}

	getFence(): string {
		return this.__fence;
	}

	setCode(code: string): void {
		const writable = this.getWritable();
		writable.__code = code;
	}

	decorate(): JSX.Element {
		return (
			<Suspense fallback={null}>
				<MermaidComponent code={this.__code} nodeKey={this.getKey()} />
			</Suspense>
		);
	}
}

export function $createMermaidNode({
	code,
	fence = "```",
	key,
}: {
	code: string;
	fence?: string;
	key?: NodeKey;
}): MermaidNode {
	return $applyNodeReplacement(new MermaidNode(code, fence, key));
}

export function $isMermaidNode(
	node: LexicalNode | null | undefined,
): node is MermaidNode {
	return node instanceof MermaidNode;
}
