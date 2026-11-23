import { describe, expect, it } from "bun:test";
import { $createCodeHighlightNode, $createCodeNode } from "@lexical/code";
import { createHeadlessEditor } from "@lexical/headless";
import {
	$createParagraphNode,
	$createRangeSelection,
	$createTextNode,
	$getRoot,
	$setSelection,
	type LexicalEditor,
	PASTE_COMMAND,
} from "lexical";
import { $exportWikiMarkdown, WIKI_NODES } from "../markdown";
import { $createWikiLinkNode, WikiLinkNode } from "../nodes/WikiLinkNode";
import { parsePastedLinkUrl, registerPasteLink } from "./PasteLinkPlugin";

function createEditor() {
	const editor = createHeadlessEditor({
		nodes: WIKI_NODES,
		onError: (error) => {
			throw error;
		},
	});
	registerPasteLink(editor);
	return editor;
}

function pasteText(
	editor: LexicalEditor,
	text: string,
	options: { hasFiles?: boolean } = {},
) {
	let prevented = false;
	const event = {
		clipboardData: {
			files: options.hasFiles ? ([{}] as unknown as FileList) : [],
			getData(type: string) {
				return type === "text/plain" ? text : "";
			},
		},
		preventDefault() {
			prevented = true;
		},
	} as unknown as ClipboardEvent;

	let handled = false;
	editor.update(
		() => {
			handled = editor.dispatchCommand(PASTE_COMMAND, event);
		},
		{ discrete: true },
	);
	return { handled, prevented };
}

function readMarkdown(editor: LexicalEditor): string {
	let md = "";
	editor.read(() => {
		md = $exportWikiMarkdown();
	});
	return md;
}

describe("parsePastedLinkUrl", () => {
	it("accepts http and https URLs", () => {
		expect(parsePastedLinkUrl("https://spiegel.de")).toEqual({
			href: "https://spiegel.de",
			text: "https://spiegel.de",
		});
		expect(
			parsePastedLinkUrl("  http://example.com/path?a=1#top  "),
		).toEqual({
			href: "http://example.com/path?a=1#top",
			text: "http://example.com/path?a=1#top",
		});
		expect(parsePastedLinkUrl("http://localhost:3000/page/1")).toEqual({
			href: "http://localhost:3000/page/1",
			text: "http://localhost:3000/page/1",
		});
	});

	it("accepts bare domains and normalizes href with https://", () => {
		expect(parsePastedLinkUrl("spiegel.de")).toEqual({
			href: "https://spiegel.de",
			text: "spiegel.de",
		});
		expect(parsePastedLinkUrl("www.spiegel.de/politik/artikel")).toEqual({
			href: "https://www.spiegel.de/politik/artikel",
			text: "www.spiegel.de/politik/artikel",
		});
		expect(parsePastedLinkUrl("münchen.de/rathaus")).toEqual({
			href: "https://münchen.de/rathaus",
			text: "münchen.de/rathaus",
		});
		expect(parsePastedLinkUrl("spiegel.de:8080/test")).toEqual({
			href: "https://spiegel.de:8080/test",
			text: "spiegel.de:8080/test",
		});
	});

	it("rejects plain text, unsafe schemes, emails and common file names", () => {
		expect(parsePastedLinkUrl("")).toBeNull();
		expect(parsePastedLinkUrl("   ")).toBeNull();
		expect(parsePastedLinkUrl("hello world")).toBeNull();
		expect(parsePastedLinkUrl("siehe spiegel.de")).toBeNull();
		expect(parsePastedLinkUrl("javascript:alert(1)")).toBeNull();
		expect(parsePastedLinkUrl("data:text/html,<h1>x</h1>")).toBeNull();
		expect(parsePastedLinkUrl("//spiegel.de")).toBeNull();
		expect(parsePastedLinkUrl("ftp://files.example.com")).toBeNull();
		expect(parsePastedLinkUrl("user@spiegel.de")).toBeNull();
		expect(parsePastedLinkUrl("3.14")).toBeNull();
		expect(parsePastedLinkUrl("v1.2.3")).toBeNull();
		expect(parsePastedLinkUrl("z.B.")).toBeNull();
		expect(parsePastedLinkUrl("package.json")).toBeNull();
		expect(parsePastedLinkUrl("index.tsx")).toBeNull();
		expect(parsePastedLinkUrl("console.log")).toBeNull();
	});
});

describe("registerPasteLink", () => {
	it("inserts a WikiLinkNode when pasting an https URL at a collapsed caret", () => {
		const editor = createEditor();
		editor.update(
			() => {
				const p = $createParagraphNode();
				$getRoot().clear();
				$getRoot().append(p);
				p.selectStart();
			},
			{ discrete: true },
		);

		const result = pasteText(editor, "https://spiegel.de");
		expect(result).toEqual({ handled: true, prevented: true });

		editor.read(() => {
			const link = $getRoot().getFirstChild()?.getFirstChild();
			expect(link).toBeInstanceOf(WikiLinkNode);
			if (!(link instanceof WikiLinkNode)) return;
			expect(link.getURL()).toBe("https://spiegel.de");
			expect(link.getTextContent()).toBe("https://spiegel.de");
		});
		expect(readMarkdown(editor)).toBe(
			"[https://spiegel.de](https://spiegel.de)\n",
		);
	});

	it("inserts a normalized WikiLinkNode when pasting a bare domain like spiegel.de", () => {
		const editor = createEditor();
		editor.update(
			() => {
				const text = $createTextNode("Siehe ");
				const p = $createParagraphNode().append(text);
				$getRoot().clear();
				$getRoot().append(p);
				text.selectEnd();
			},
			{ discrete: true },
		);

		const result = pasteText(editor, "spiegel.de");
		expect(result).toEqual({ handled: true, prevented: true });
		expect(readMarkdown(editor)).toBe("Siehe [spiegel.de](https://spiegel.de)\n");
	});

	it("turns selected text into a link pointing to the pasted URL", () => {
		const editor = createEditor();
		editor.update(
			() => {
				const text = $createTextNode("Lies den Artikel hier");
				const p = $createParagraphNode().append(text);
				$getRoot().clear();
				$getRoot().append(p);
				const selection = $createRangeSelection();
				selection.anchor.set(text.getKey(), 9, "text");
				selection.focus.set(text.getKey(), 16, "text");
				$setSelection(selection);
			},
			{ discrete: true },
		);

		const result = pasteText(editor, "spiegel.de");
		expect(result).toEqual({ handled: true, prevented: true });
		expect(readMarkdown(editor)).toBe(
			"Lies den [Artikel](https://spiegel.de) hier\n",
		);
	});

	it("preserves inline formatting when linking selected text", () => {
		const editor = createEditor();
		editor.update(
			() => {
				const bold = $createTextNode("Wichtig");
				bold.toggleFormat("bold");
				const p = $createParagraphNode().append(bold);
				$getRoot().clear();
				$getRoot().append(p);
				bold.select(0, 7);
			},
			{ discrete: true },
		);

		const result = pasteText(editor, "https://spiegel.de");
		expect(result).toEqual({ handled: true, prevented: true });
		expect(readMarkdown(editor)).toBe("[**Wichtig**](https://spiegel.de)\n");
	});

	it("updates the URL when pasting onto an existing selected link", () => {
		const editor = createEditor();
		editor.update(
			() => {
				const link = $createWikiLinkNode("https://old.example");
				const text = $createTextNode("Nachrichten");
				link.append(text);
				const p = $createParagraphNode().append(link);
				$getRoot().clear();
				$getRoot().append(p);
				text.select(0, 11);
			},
			{ discrete: true },
		);

		const result = pasteText(editor, "https://spiegel.de");
		expect(result).toEqual({ handled: true, prevented: true });
		expect(readMarkdown(editor)).toBe("[Nachrichten](https://spiegel.de)\n");
	});

	it("does not intercept pasting inside a code block", () => {
		const editor = createEditor();
		editor.update(
			() => {
				const code = $createCodeNode("ts");
				const text = $createCodeHighlightNode("const url = ");
				code.append(text);
				$getRoot().clear();
				$getRoot().append(code);
				text.selectEnd();
			},
			{ discrete: true },
		);

		const result = pasteText(editor, "https://spiegel.de");
		expect(result).toEqual({ handled: false, prevented: false });
	});

	it("does not intercept plain text, file pastes, or read-only editors", () => {
		const editor = createEditor();
		editor.update(
			() => {
				const p = $createParagraphNode();
				$getRoot().clear();
				$getRoot().append(p);
				p.selectStart();
			},
			{ discrete: true },
		);

		expect(pasteText(editor, "einfacher Text")).toEqual({
			handled: false,
			prevented: false,
		});
		expect(pasteText(editor, "https://spiegel.de", { hasFiles: true })).toEqual(
			{
				handled: false,
				prevented: false,
			},
		);

		editor.setEditable(false);
		expect(pasteText(editor, "https://spiegel.de")).toEqual({
			handled: false,
			prevented: false,
		});
	});
});
