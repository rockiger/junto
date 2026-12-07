/**
 * Hard criterion of the Slate->Lexical migration: Markdown -> Lexical -> Markdown
 * must be byte-idempotent for all converted .gwiki samples, otherwise every
 * open+save would create a new Drive revision.
 */

import { describe, expect, it } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { createHeadlessEditor } from "@lexical/headless";
import {
	$exportWikiMarkdown,
	$importWikiMarkdown,
	WIKI_NODES,
} from "../src/components/Editor/lexical/markdown.js";
import { slate0ValueToMarkdown } from "./lib/slate0.47ToMarkdown.mjs";

const root = path.join(import.meta.dirname, "..", "slate_samples");

function roundTrip(markdown) {
	const editor = createHeadlessEditor({
		nodes: WIKI_NODES,
		onError: (err) => {
			throw err;
		},
	});
	editor.update(() => $importWikiMarkdown(markdown), { discrete: true });
	let out = "";
	editor.read(() => {
		out = $exportWikiMarkdown();
	});
	return out;
}

describe("Markdown -> Lexical -> Markdown round trip", () => {
	it("empty document", () => {
		expect(roundTrip("")).toBe("");
	});

	it("basic blocks are byte-idempotent", () => {
		const md = [
			"# H1",
			"",
			"Text with **bold**, *italic*, ~~strike~~, `code` and <u>underline</u>.",
			"",
			"> A quote",
			"",
			"- one",
			"- two",
			"    - nested",
			"",
			"1. first",
			"2. second",
			"",
			"- [x] done",
			"- [ ] open",
			"",
			"```js",
			"const x = 1",
			"```",
			"",
			"![](https://example.com/img.png)",
			"",
			"![alt](https://example.com/sized.png =300x200)",
			"",
			"[Link](https://example.com/)",
			"",
			"| H1 | H2 |",
			"| --- | --- |",
			"| a | b |",
			"",
			"|  |  |",
			"| --- | --- |",
			"| headless | table |",
			"",
		].join("\n");
		expect(roundTrip(md)).toBe(md);
	});

	it("column layouts are byte-idempotent", () => {
		const md = [
			"::: layout 1fr 1fr",
			"Left **bold**",
			":::column",
			"Right column",
			":::",
			"",
			"::: layout 3fr 1fr",
			"Wide",
			":::column",
			"Narrow",
			":::",
			"",
			"::: layout 1fr 1fr 1fr",
			"One",
			":::column",
			"Two",
			":::column",
			"Three",
			":::",
			"",
			"::: layout 1fr 2fr 1fr",
			"A",
			":::column",
			"B",
			":::column",
			"C",
			":::",
			"",
			"::: layout 1fr 1fr 1fr 1fr",
			"Q1",
			":::column",
			"Q2",
			":::column",
			"Q3",
			":::column",
			"Q4",
			":::",
			"",
		].join("\n");
		expect(roundTrip(md)).toBe(md);
	});

	it("block formatting inside columns is byte-idempotent", () => {
		const md = [
			"::: layout 1fr 1fr",
			"## Beispiel",
			"",
			"Text with **bold** and *italic*.",
			"",
			"- one",
			"- two",
			"",
			"- [x] done",
			"- [ ] open",
			"",
			"> A quote",
			"",
			"```js",
			"const x = 1",
			"```",
			"",
			"| H1 | H2 |",
			"| --- | --- |",
			"| a | b |",
			":::column",
			"### Rechts",
			"",
			"1. first",
			"2. second",
			":::",
			"",
		].join("\n");
		expect(roundTrip(md)).toBe(md);
	});

	it("block widths are byte-idempotent", () => {
		const md = [
			":::width wide",
			"A wide paragraph.",
			":::endwidth",
			"",
			":::width full",
			"# Full heading",
			":::endwidth",
			"",
			":::width readable",
			"| H1 | H2 |",
			"| --- | --- |",
			"| a | b |",
			":::endwidth",
			"",
			":::width full",
			"::: layout 1fr 1fr",
			"Left",
			":::column",
			"Right",
			":::",
			":::endwidth",
			"",
		].join("\n");
		expect(roundTrip(md)).toBe(md);
	});

	it("excalidraw blocks are byte-idempotent", () => {
		const md = [
			"::: excalidraw meeting-notes-a1b2c3d4.excalidraw.json",
			":::",
			"",
			"Before",
			"",
			"::: excalidraw my-page-deadbeef.excalidraw.json =620x410",
			":::",
			"",
			"::: excalidraw partial-width-12345678.excalidraw.json =620x",
			":::",
			"",
		].join("\n");
		expect(roundTrip(md)).toBe(md);
	});

	it("mermaid blocks are byte-idempotent", () => {
		const md = [
			"Intro",
			"",
			"```js",
			"const x = 1",
			"```",
			"",
			"```mermaid",
			"flowchart TD",
			'    Start(["Start<br/>Timer 30 Min"]) --> S1["1. Inbox leeren<br/>5 Min"]',
			'    S1 --> S2["2. Next + Projekte<br/>10 Min"]',
			'    S2 --> S3["3. Waiting<br/>2 Min"]',
			'    S3 --> S4["4. Kalender & Keystone<br/>8 Min"]',
			'    S4 --> S5["5. Someday/Maybe scan<br/>5 Min"]',
			'    S5 --> Done(["Review fertig<br/>Eintrag gespeichert"])',
			"```",
			"",
			"After",
			"",
		].join("\n");
		expect(roundTrip(md)).toBe(md);
	});

	it("child page blocks are byte-idempotent", () => {
		const md = ["Before", "", "::: children", ":::", "", "After", ""].join(
			"\n",
		);
		expect(roundTrip(md)).toBe(md);
	});

	it("text color and highlight markers are byte-idempotent", () => {
		const md = [
			'Plain <span style="color: #dc2626">red text</span> and <mark style="background-color: #fef08a">highlighted</mark>.',
			"",
			'Combined <mark style="background-color: #bbf7d0"><span style="color: #1a73e8"><u>**important**</u></span></mark> note.',
			"",
		].join("\n");
		expect(roundTrip(md)).toBe(md);
	});

	it("collapsible details blocks are byte-idempotent", () => {
		const md = [
			"Before",
			"",
			"<details>",
			"<summary>Closed by default</summary>",
			"",
			"Hidden body with **bold** text.",
			"",
			"- item 1",
			"- item 2",
			"",
			"</details>",
			"",
			"<details open>",
			"<summary>Open with **formatted** title</summary>",
			"",
			"Visible content.",
			"",
			"</details>",
			"",
			"<details>",
			"<summary>Empty section</summary>",
			"",
			"</details>",
			"",
			":::width readable",
			"<details>",
			"<summary>Readable width collapsible</summary>",
			"",
			"Scoped width.",
			"",
			"</details>",
			":::endwidth",
			"",
			"After",
			"",
		].join("\n");
		expect(roundTrip(md)).toBe(md);
	});

	it("web embed blocks are byte-idempotent", () => {
		const md = [
			"Watch this:",
			"",
			"::: embed https://www.youtube.com/watch?v=dQw4w9WgXcQ",
			":::",
			"",
			"::: embed https://x.com/jack/status/20",
			":::",
			"",
			"::: embed https://www.instagram.com/p/Cu12345abc/",
			":::",
			"",
			"Done.",
			"",
		].join("\n");
		expect(roundTrip(md)).toBe(md);
	});

	it("inserted excalidraw node serializes to markdown block", async () => {
		const { $createExcalidrawNode } = await import(
			"../src/components/Editor/lexical/nodes/ExcalidrawNode.tsx"
		);
		const { $insertNodeToNearestRoot } = await import("@lexical/utils");
		const { HISTORY_MERGE_TAG } = await import("lexical");
		const editor = createHeadlessEditor({
			nodes: WIKI_NODES,
			onError: (err) => {
				throw err;
			},
		});
		editor.update(
			() => {
				$insertNodeToNearestRoot(
					$createExcalidrawNode({
						fileName: "meeting-notes-a1b2c3d4.excalidraw.json",
					}),
				);
			},
			{ discrete: true, tag: HISTORY_MERGE_TAG },
		);
		let out = "";
		editor.read(() => {
			out = $exportWikiMarkdown();
		});
		expect(out).toBe(
			"::: excalidraw meeting-notes-a1b2c3d4.excalidraw.json\n:::\n\n",
		);
	});

	it("resized excalidraw node persists rounded dimensions in markdown", async () => {
		const { $createExcalidrawNode, $isExcalidrawNode } = await import(
			"../src/components/Editor/lexical/nodes/ExcalidrawNode.tsx"
		);
		const { $insertNodeToNearestRoot } = await import("@lexical/utils");
		const { $getRoot } = await import("lexical");
		const editor = createHeadlessEditor({
			nodes: WIKI_NODES,
			onError: (err) => {
				throw err;
			},
		});
		editor.update(
			() => {
				const node = $createExcalidrawNode({
					fileName: "meeting-notes-a1b2c3d4.excalidraw.json",
				});
				$insertNodeToNearestRoot(node);
				node.setWidthAndHeight(620.4, 410.6);
			},
			{ discrete: true },
		);
		let out = "";
		editor.read(() => {
			out = $exportWikiMarkdown();
		});
		expect(out).toBe(
			"::: excalidraw meeting-notes-a1b2c3d4.excalidraw.json =620x411\n:::\n\n",
		);

		// Re-import und prüfen, ob width/height wiederhergestellt werden
		const reloaded = createHeadlessEditor({
			nodes: WIKI_NODES,
			onError: (err) => {
				throw err;
			},
		});
		reloaded.update(
			() => {
				$importWikiMarkdown(out);
			},
			{ discrete: true },
		);
		let width;
		let height;
		reloaded.read(() => {
			const first = $getRoot().getFirstChild();
			if ($isExcalidrawNode(first)) {
				width = first.getWidth();
				height = first.getHeight();
			}
		});
		expect(width).toBe(620);
		expect(height).toBe(411);
	});

	it("all converted slate_samples are byte-idempotent", async () => {
		const files = (await readdir(root)).filter((f) =>
			f.toLowerCase().endsWith(".gwiki"),
		);
		expect(files.length).toBeGreaterThan(0);
		for (const file of files) {
			const raw = await readFile(path.join(root, file), "utf8");
			const md = slate0ValueToMarkdown(raw);
			const once = roundTrip(md);
			expect(once).toBe(md);
			// stability of the round trip itself
			expect(roundTrip(once)).toBe(once);
		}
	});
});
