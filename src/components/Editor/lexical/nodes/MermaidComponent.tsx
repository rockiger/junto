import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { useLexicalEditable } from "@lexical/react/useLexicalEditable";
import { $getNodeByKey, type NodeKey } from "lexical";
import { useEffect, useState } from "react";
import { $isMermaidNode } from "./MermaidNode";

/**
 * Mermaid einmal laden und konfigurieren.
 * `antiscript` lässt `<br/>` in Labels zu (übliches Mermaid) und entfernt
 * Script-Tags. `suppressErrorRendering` verhindert, dass Mermaid bei
 * Syntaxfehlern ein eigenes Fehler-SVG ins Dokument schreibt.
 */
let mermaidApi: Promise<typeof import("mermaid").default> | null = null;

function loadMermaid() {
	if (!mermaidApi) {
		mermaidApi = import("mermaid").then((mod) => {
			const mermaid = mod.default;
			mermaid.initialize({
				fontFamily: "inherit",
				htmlLabels: true,
				securityLevel: "antiscript",
				startOnLoad: false,
				suppressErrorRendering: true,
			});
			return mermaid;
		});
	}
	return mermaidApi;
}

let renderQueue: Promise<unknown> = Promise.resolve();
let renderSeq = 0;

function renderDiagram(code: string) {
	const id = `junto-mermaid-${++renderSeq}`;
	const run = renderQueue.then(async () => {
		const mermaid = await loadMermaid();
		return mermaid.render(id, code);
	});
	renderQueue = run.then(
		() => undefined,
		() => undefined,
	);
	return run;
}

/**
 * Zeichnet den Mermaid-Quelltext. Im Editmodus liegt der Quelltext
 * eingeklappt darunter, damit das Diagramm korrigiert werden kann,
 * ohne den Fence im Markdown von Hand zu suchen.
 */
export default function MermaidComponent({
	code,
	nodeKey,
}: {
	code: string;
	nodeKey: NodeKey;
}) {
	const [editor] = useLexicalComposerContext();
	const isEditable = useLexicalEditable();
	const [svg, setSvg] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [draft, setDraft] = useState(code);

	useEffect(() => {
		setDraft(code);
	}, [code]);

	useEffect(() => {
		if (code.trim().length === 0) {
			setSvg(null);
			setError(null);
			return;
		}

		let cancelled = false;
		renderDiagram(code).then(
			(result) => {
				if (cancelled) return;
				setSvg(result.svg);
				setError(null);
			},
			(err: unknown) => {
				if (cancelled) return;
				setSvg(null);
				setError(err instanceof Error ? err.message : "Invalid diagram");
			},
		);
		return () => {
			cancelled = true;
		};
	}, [code]);

	function commitDraft() {
		if (draft === code) return;
		editor.update(() => {
			const node = $getNodeByKey(nodeKey);
			if ($isMermaidNode(node)) node.setCode(draft);
		});
	}

	return (
		<>
			{svg ? (
				<div
					aria-label="Diagram"
					className="lexical-mermaid-diagram"
					dangerouslySetInnerHTML={{ __html: svg }}
					role="img"
				/>
			) : error ? (
				<pre className="lexical-mermaid-error">{error}</pre>
			) : (
				<div className="lexical-mermaid-pending" />
			)}
			{isEditable ? (
				<details className="lexical-mermaid-source">
					<summary>Source</summary>
					<textarea
						onBlur={commitDraft}
						onChange={(event) => setDraft(event.target.value)}
						onKeyDown={(event) => event.stopPropagation()}
						spellCheck={false}
						value={draft}
					/>
				</details>
			) : null}
		</>
	);
}
