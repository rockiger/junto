import { CodeNode } from "@lexical/code-core";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { $nodesOfType } from "lexical";
import { useEffect } from "react";

/**
 * Lazily registers PrismJS syntax highlighting only when a `CodeNode` exists
 * in the document or is inserted during editing.
 *
 * What: Watches for existing or newly created `CodeNode`s and dynamically
 * imports `@lexical/code-prism` on demand.
 * Why: Keeps PrismJS and its 16 bundled language grammars out of the initial
 * page chunk for wiki pages without code blocks.
 * How: Checks `$nodesOfType(CodeNode)` on mount, subscribes to `CodeNode`
 * mutations, and registers `registerCodeHighlighting(editor)` once loaded
 * (which automatically highlights existing code blocks and manages gutters).
 */
export default function CodeHighlightPlugin() {
	const [editor] = useLexicalComposerContext();

	useEffect(() => {
		let disposed = false;
		let loading = false;
		let unregisterHighlighting = null;

		const ensureHighlighting = () => {
			if (disposed || loading || unregisterHighlighting) return;
			loading = true;
			void import("@lexical/code-prism")
				.then(({ registerCodeHighlighting }) => {
					if (disposed) return;
					unregisterHighlighting = registerCodeHighlighting(editor);
				})
				.catch((error) => {
					loading = false;
					console.error("Failed to load code highlighting", error);
				});
		};

		const hasInitialCodeBlock = editor
			.getEditorState()
			.read(() => $nodesOfType(CodeNode).length > 0);
		if (hasInitialCodeBlock) {
			ensureHighlighting();
		}

		const unregisterMutation = editor.registerMutationListener(
			CodeNode,
			(mutatedNodes) => {
				for (const [, mutation] of mutatedNodes) {
					if (mutation !== "destroyed") {
						ensureHighlighting();
						break;
					}
				}
			},
		);

		return () => {
			disposed = true;
			unregisterMutation();
			unregisterHighlighting?.();
		};
	}, [editor]);

	return null;
}
