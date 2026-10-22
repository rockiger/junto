import { describe, expect, it } from "bun:test";
import { createHeadlessEditor } from "@lexical/headless";
import {
	$createParagraphNode,
	$createTextNode,
	$getRoot,
	type LexicalEditor,
} from "lexical";
import { $createWikiLinkNode, WikiLinkNode } from "../nodes/WikiLinkNode";
import {
	$editLinkNode,
	$removeLinkNode,
	linkPopupHref,
} from "./linkNodeEdit";

function createEditor() {
	return createHeadlessEditor({
		nodes: [WikiLinkNode],
		onError: (error) => {
			throw error;
		},
	});
}

function seedLink(editor: LexicalEditor, href: string, text: string) {
	let key = "";
	editor.update(
		() => {
			const link = $createWikiLinkNode(href);
			link.append($createTextNode(text));
			$getRoot().clear();
			$getRoot().append($createParagraphNode().append(link));
			key = link.getKey();
		},
		{ discrete: true },
	);
	return key;
}

describe("linkPopupHref", () => {
	it("normalizes wiki links and keeps ordinary URLs", () => {
		expect(linkPopupHref("https://example.com/docs")).toBe(
			"https://example.com/docs",
		);
		expect(linkPopupHref("/page/abc")).toBe("/page/abc");
		expect(linkPopupHref("https://fulcrum.test/page/abc")).toBe("/page/abc");
		expect(linkPopupHref("javascript:alert(1)")).toBeNull();
		expect(linkPopupHref("//evil.example")).toBeNull();
	});
});

describe("$editLinkNode", () => {
	it("updates the url and the visible text", () => {
		const editor = createEditor();
		const key = seedLink(editor, "https://old.example", "Old");

		editor.update(
			() => {
				expect($editLinkNode(key, "https://new.example", "New")).toBe(true);
			},
			{ discrete: true },
		);

		editor.read(() => {
			const link = $getRoot().getFirstChild()?.getFirstChild();
			expect(link).toBeInstanceOf(WikiLinkNode);
			if (!(link instanceof WikiLinkNode)) return;
			expect(link.getURL()).toBe("https://new.example");
			expect(link.getTextContent()).toBe("New");
		});
	});
});

describe("$removeLinkNode", () => {
	it("unwraps the link and keeps the text", () => {
		const editor = createEditor();
		const key = seedLink(editor, "https://example.com", "Example");

		editor.update(
			() => {
				expect($removeLinkNode(key)).toBe(true);
			},
			{ discrete: true },
		);

		editor.read(() => {
			const paragraph = $getRoot().getFirstChild();
			expect(paragraph?.getType()).toBe("paragraph");
			expect(paragraph?.getTextContent()).toBe("Example");
			expect(paragraph?.getFirstChild()?.getType()).toBe("text");
		});
	});
});
