import {
	$applyNodeReplacement,
	DecoratorNode,
	type DOMExportOutput,
	type EditorConfig,
	type LexicalNode,
	type NodeKey,
	type SerializedLexicalNode,
} from "lexical";
import { type JSX, lazy, Suspense } from "react";

const ChildrenDisplayComponent = lazy(
	() => import("./ChildrenDisplayComponent"),
);

/**
 * Block, der die Seiten unter der aktuellen Seite anzeigt.
 * Im Markdown steht nur `::: children`, die Liste kommt live aus dem Dateibaum.
 */
export class ChildrenDisplayNode extends DecoratorNode<JSX.Element> {
	static getType(): string {
		return "children-display";
	}

	static clone(node: ChildrenDisplayNode): ChildrenDisplayNode {
		return new ChildrenDisplayNode(node.__key);
	}

	static importJSON(
		serializedNode: SerializedLexicalNode,
	): ChildrenDisplayNode {
		return $createChildrenDisplayNode().updateFromJSON(serializedNode);
	}

	constructor(key?: NodeKey) {
		super(key);
	}

	exportJSON(): SerializedLexicalNode {
		return {
			...super.exportJSON(),
			type: "children-display",
			version: 1,
		};
	}

	exportDOM(): DOMExportOutput {
		const element = document.createElement("div");
		element.setAttribute("data-children-display", "true");
		return { element };
	}

	createDOM(config: EditorConfig): HTMLElement {
		const element = document.createElement("div");
		const className = config.theme.childrenDisplay;
		if (className !== undefined) {
			element.className = className;
		}
		element.setAttribute("data-children-display", "true");
		return element;
	}

	updateDOM(): false {
		return false;
	}

	isInline(): boolean {
		return false;
	}

	decorate(): JSX.Element {
		return (
			<Suspense fallback={null}>
				<ChildrenDisplayComponent />
			</Suspense>
		);
	}
}

export function $createChildrenDisplayNode(): ChildrenDisplayNode {
	return $applyNodeReplacement(new ChildrenDisplayNode());
}

export function $isChildrenDisplayNode(
	node: LexicalNode | null | undefined,
): node is ChildrenDisplayNode {
	return node instanceof ChildrenDisplayNode;
}
