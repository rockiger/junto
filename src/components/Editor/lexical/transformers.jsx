/**
 * Markdown dialect of the wiki (GFM + <u> underline), aligned with
 * scripts/lib/slate0.47ToMarkdown.mjs. Markdown -> Lexical -> Markdown
 * must be byte-idempotent (see scripts/lexical-roundtrip.test.mjs).
 */
import {
	$convertFromMarkdownString,
	$convertToMarkdownString,
	CHECK_LIST,
	ELEMENT_TRANSFORMERS,
	MULTILINE_ELEMENT_TRANSFORMERS,
	TEXT_FORMAT_TRANSFORMERS,
	TEXT_MATCH_TRANSFORMERS,
} from "@lexical/markdown";
import {
	$createTableCellNode,
	$createTableNode,
	$createTableRowNode,
	$isTableCellNode,
	$isTableNode,
	$isTableRowNode,
	TableCellHeaderStates,
	TableCellNode,
	TableNode,
	TableRowNode,
} from "@lexical/table";
import { $createParagraphNode, $isParagraphNode, $isTextNode } from "lexical";
import { isPageWidth } from "../../../lib/pageWidth";
import { getLayoutColumnCount, LAYOUT_COLUMN_SEPARATOR } from "./layoutPresets";
import {
	isSafeCssColor,
	mergeInlineTextStyle,
	parseInlineTextStyle,
} from "./lib/textColors";
import {
	$createBlockWidthNode,
	$isBlockWidthNode,
	BlockWidthNode,
} from "./nodes/BlockWidthNode";
import {
	$createChildrenDisplayNode,
	$isChildrenDisplayNode,
	ChildrenDisplayNode,
} from "./nodes/ChildrenDisplayNode";
import {
	$createCollapsibleContainerNode,
	$isCollapsibleContainerNode,
	CollapsibleContainerNode,
} from "./nodes/CollapsibleContainerNode";
import {
	$createCollapsibleContentNode,
	$isCollapsibleContentNode,
	CollapsibleContentNode,
} from "./nodes/CollapsibleContentNode";
import {
	$createCollapsibleTitleNode,
	$isCollapsibleTitleNode,
	CollapsibleTitleNode,
} from "./nodes/CollapsibleTitleNode";
import {
	$createEmbedNode,
	$isEmbedNode,
	EmbedNode,
} from "./nodes/EmbedNode";
import {
	$createExcalidrawNode,
	$isExcalidrawNode,
	ExcalidrawNode,
} from "./nodes/ExcalidrawNode";
import { $createImageNode, $isImageNode, ImageNode } from "./nodes/ImageNode";
import {
	$createLayoutContainerNode,
	$isLayoutContainerNode,
	LayoutContainerNode,
} from "./nodes/LayoutContainerNode";
import {
	$createLayoutItemNode,
	$isLayoutItemNode,
	LayoutItemNode,
} from "./nodes/LayoutItemNode";
import {
	$createMermaidNode,
	$isMermaidNode,
	MermaidNode,
} from "./nodes/MermaidNode";

// markdown-it-imsize: ![alt](url =100x200)
const IMAGE_IMSIZE_SUFFIX_REG_EXP = /\s+=(\d*)x(\d*)$/;

function parseImageMarkdownTarget(rawTarget) {
	const sizeMatch = rawTarget.match(IMAGE_IMSIZE_SUFFIX_REG_EXP);
	if (!sizeMatch) {
		return { src: rawTarget, width: "inherit", height: "inherit" };
	}
	const [, widthStr, heightStr] = sizeMatch;
	const src = rawTarget.slice(0, sizeMatch.index).trimEnd();
	const width = widthStr ? Number.parseInt(widthStr, 10) : "inherit";
	const height = heightStr ? Number.parseInt(heightStr, 10) : "inherit";
	return { src, width, height };
}

/**
 * Formatiert explizite Node-Maße als `=WxH`-Markdown-Suffix (z. B. ` =620x410`).
 *
 * Was: Erzeugt den optionalen Größen-Suffix für `IMAGE`- und `EXCALIDRAW`-Transformer.
 * Warum: Einheitliche, menschenlesbare Größenpersistenz im Markdown ohne Nachkommastellen.
 * Wie: Gibt `""` zurück, wenn beide Maße `"inherit"` sind; numerische Werte werden mit `Math.round` gerundet.
 */
function formatImageMarkdownSize(width, height) {
	if (width === "inherit" && height === "inherit") return "";
	const w = width === "inherit" ? "" : String(Math.round(width));
	const h = height === "inherit" ? "" : String(Math.round(height));
	return ` =${w}x${h}`;
}

export const IMAGE = {
	dependencies: [ImageNode],
	export: (node) => {
		if (!$isImageNode(node)) return null;
		const size = formatImageMarkdownSize(node.getWidth(), node.getHeight());
		return `![${node.getAltText()}](${node.getSrc()}${size})`;
	},
	importRegExp: /!(?:\[([^[]*)\])(?:\(([^(]+)\))/,
	regExp: /!(?:\[([^[]*)\])(?:\(([^(]+)\))$/,
	replace: (textNode, match) => {
		const [, altText, rawTarget] = match;
		const { src, width, height } = parseImageMarkdownTarget(rawTarget);
		const imageNode = $createImageNode({ altText, height, src, width });
		textNode.replace(imageNode);
	},
	trigger: ")",
	type: "text-match",
};

/**
 * Gemeinsamer Markdown-Export für Inline-HTML-Formatierungen (`<u>`, Textfarbe, Textmarker).
 *
 * Was: Umschließt einen formatierten `TextNode` deterministisch von innen nach außen mit
 * `<u>`, `<span style="color: ...">` und `<mark style="background-color: ...">`.
 * Warum: `@lexical/markdown` bricht nach dem ersten erfolgreichen `TextMatchTransformer`-Export
 * pro Knoten ab. Würden `UNDERLINE`, `TEXT_COLOR` und `TEXT_HIGHLIGHT` getrennt exportieren,
 * gingen kombinierte Formatierungen auf demselben Text verloren.
 */
function exportStyledText(node, _exportChildren, exportFormat) {
	if (!$isTextNode(node)) return null;
	const hasUnderline = node.hasFormat("underline");
	const { color, backgroundColor } = parseInlineTextStyle(node.getStyle());
	if (!hasUnderline && !color && !backgroundColor) return null;

	let result = exportFormat(node, node.getTextContent());
	if (hasUnderline) {
		result = `<u>${result}</u>`;
	}
	if (color) {
		result = `<span style="color: ${color}">${result}</span>`;
	}
	if (backgroundColor) {
		result = `<mark style="background-color: ${backgroundColor}">${result}</mark>`;
	}
	return result;
}

export const TEXT_HIGHLIGHT = {
	dependencies: [],
	export: exportStyledText,
	importRegExp: /<mark style="background-color:\s*([^";<>]+)">(.*?)<\/mark>/,
	regExp: /<mark style="background-color:\s*([^";<>]+)">(.*?)<\/mark>$/,
	replace: (textNode, match) => {
		const color = match[1].trim();
		if (!isSafeCssColor(color)) return;
		textNode.setTextContent(match[2]);
		textNode.setStyle(
			mergeInlineTextStyle(textNode.getStyle(), { backgroundColor: color }),
		);
		return textNode;
	},
	type: "text-match",
};

export const TEXT_COLOR = {
	dependencies: [],
	export: () => null,
	importRegExp: /<span style="color:\s*([^";<>]+)">(.*?)<\/span>/,
	regExp: /<span style="color:\s*([^";<>]+)">(.*?)<\/span>$/,
	replace: (textNode, match) => {
		const color = match[1].trim();
		if (!isSafeCssColor(color)) return;
		textNode.setTextContent(match[2]);
		textNode.setStyle(mergeInlineTextStyle(textNode.getStyle(), { color }));
		return textNode;
	},
	type: "text-match",
};

export const UNDERLINE = {
	dependencies: [],
	export: () => null,
	importRegExp: /<u>(.*?)<\/u>/,
	regExp: /<u>(.*?)<\/u>$/,
	replace: (textNode, match) => {
		textNode.setTextContent(match[1]);
		textNode.toggleFormat("underline");
		return textNode;
	},
	type: "text-match",
};

/* -------- Table (port of the Lexical playground TABLE transformer) -------- */

const TABLE_ROW_REG_EXP = /^(?:\|)(.+)(?:\|)\s?$/;
// Requires at least one hyphen per cell so empty header rows (`|  |  |`,
// used for headless tables) are not mistaken for divider rows.
const TABLE_ROW_DIVIDER_REG_EXP = /^(\| ?:?-+:? ?)+\|\s?$/;

function getTableColumnsSize(table) {
	const row = table.getFirstChild();
	return $isTableRowNode(row) ? row.getChildrenSize() : 0;
}

function createTableCell(textContent) {
	const normalized = textContent.replace(/\\n/g, "\n").trim();
	const cell = $createTableCellNode(TableCellHeaderStates.NO_STATUS);
	$convertFromMarkdownString(normalized, WIKI_TRANSFORMERS, cell);
	return cell;
}

function mapToTableCells(textContent) {
	const match = textContent.match(TABLE_ROW_REG_EXP);
	if (!match || !match[1]) return null;
	return match[1].split("|").map((text) => createTableCell(text));
}

export const TABLE = {
	dependencies: [TableNode, TableRowNode, TableCellNode],
	export: (node) => {
		if (!$isTableNode(node)) return null;

		const output = [];
		for (const row of node.getChildren()) {
			const rowOutput = [];
			if (!$isTableRowNode(row)) continue;

			let isHeaderRow = false;
			for (const cell of row.getChildren()) {
				if ($isTableCellNode(cell)) {
					rowOutput.push(
						$convertToMarkdownString(WIKI_TRANSFORMERS, cell).replace(
							/\n/g,
							"\\n",
						),
					);
					if (cell.__headerState === TableCellHeaderStates.ROW) {
						isHeaderRow = true;
					}
				}
			}

			output.push(`| ${rowOutput.join(" | ")} |`);
			if (isHeaderRow) {
				output.push(`| ${rowOutput.map(() => "---").join(" | ")} |`);
			}
		}

		return output.join("\n");
	},
	regExp: TABLE_ROW_REG_EXP,
	replace: (parentNode, _children, match, isImport) => {
		// Header row separator: mark previous row cells as header
		if (TABLE_ROW_DIVIDER_REG_EXP.test(match[0])) {
			const table = parentNode.getPreviousSibling();
			if (!table || !$isTableNode(table)) return;

			const rows = table.getChildren();
			const lastRow = rows[rows.length - 1];
			if (!lastRow || !$isTableRowNode(lastRow)) return;

			lastRow.getChildren().forEach((cell) => {
				if (!$isTableCellNode(cell)) return;
				cell.setHeaderStyles(
					TableCellHeaderStates.ROW,
					TableCellHeaderStates.ROW,
				);
			});

			parentNode.remove();
			return;
		}

		const matchCells = mapToTableCells(match[0]);
		if (matchCells == null) return;

		const rows = [matchCells];
		let sibling = parentNode.getPreviousSibling();
		let maxCells = matchCells.length;

		// Glue preceding paragraph lines that also look like table rows
		while (sibling) {
			if (!$isParagraphNode(sibling)) break;
			if (sibling.getChildrenSize() !== 1) break;

			const firstChild = sibling.getFirstChild();
			if (!$isTextNode(firstChild)) break;

			const cells = mapToTableCells(firstChild.getTextContent());
			if (cells == null) break;

			maxCells = Math.max(maxCells, cells.length);
			rows.unshift(cells);
			const previousSibling = sibling.getPreviousSibling();
			sibling.remove();
			sibling = previousSibling;
		}

		const table = $createTableNode();
		for (const cells of rows) {
			const tableRow = $createTableRowNode();
			table.append(tableRow);
			for (let i = 0; i < maxCells; i++) {
				tableRow.append(i < cells.length ? cells[i] : createTableCell(""));
			}
		}

		const previousSibling = parentNode.getPreviousSibling();
		if (
			$isTableNode(previousSibling) &&
			getTableColumnsSize(previousSibling) === maxCells
		) {
			previousSibling.append(...table.getChildren());
			parentNode.remove();
		} else {
			parentNode.replace(table);
		}

		if (!isImport) {
			table.selectEnd();
		}
	},
	type: "element",
};

/* -------- Layout columns (::: layout … ::: with :::column separators) -------- */

const LAYOUT_START_REG_EXP = /^::: layout (.+?)\s*$/;
const LAYOUT_END_REG_EXP = /^:::\s*$/;

function splitLayoutColumnLines(lines) {
	const columns = [];
	let current = [];
	for (const line of lines) {
		if (line.trim() === LAYOUT_COLUMN_SEPARATOR) {
			columns.push(current.join("\n"));
			current = [];
		} else {
			current.push(line);
		}
	}
	columns.push(current.join("\n"));
	return columns;
}

function createLayoutItemFromMarkdown(textContent) {
	const item = $createLayoutItemNode();
	const normalized = textContent.replace(/\\n/g, "\n");
	if (normalized.trim().length > 0) {
		$convertFromMarkdownString(normalized, WIKI_TRANSFORMERS, item);
	} else {
		item.append($createParagraphNode());
	}
	return item;
}

/*
 * Spalteninhalt als vollständiges Markdown. traverseChildren würde
 * Überschriften, Listen, Zitate, Code und Tabellen nur als Text ausgeben:
 * `## Beispiel` käme als `Beispiel` zurück.
 */
export const LAYOUT = {
	dependencies: [LayoutContainerNode, LayoutItemNode],
	export: (node) => {
		if (!$isLayoutContainerNode(node)) return null;

		const template = node.getTemplateColumns();
		const parts = [];
		let first = true;
		for (const child of node.getChildren()) {
			if (!$isLayoutItemNode(child)) continue;
			const markdown = $convertToMarkdownString(
				WIKI_TRANSFORMERS,
				child,
			).replace(/\s+$/, "");
			if (!first) parts.push(LAYOUT_COLUMN_SEPARATOR);
			parts.push(markdown);
			first = false;
		}

		return `::: layout ${template}\n${parts.join("\n")}\n:::`;
	},
	regExpEnd: LAYOUT_END_REG_EXP,
	regExpStart: LAYOUT_START_REG_EXP,
	replace: (rootNode, _children, startMatch, _endMatch, linesInBetween) => {
		const template = startMatch[1].trim();
		const expectedCount = getLayoutColumnCount(template);
		let columnTexts = linesInBetween
			? splitLayoutColumnLines(linesInBetween)
			: [];

		while (columnTexts.length < expectedCount) {
			columnTexts.push("");
		}
		if (columnTexts.length > expectedCount) {
			columnTexts = columnTexts.slice(0, expectedCount);
		}

		const container = $createLayoutContainerNode(template);
		for (const columnText of columnTexts) {
			container.append(createLayoutItemFromMarkdown(columnText));
		}
		rootNode.append(container);
	},
	type: "multiline-element",
};

/* -------- Excalidraw (::: excalidraw filename.excalidraw.json [=WxH] :::) -------- */

const EXCALIDRAW_START_REG_EXP = /^::: excalidraw (.+?)\s*$/;
const EXCALIDRAW_END_REG_EXP = /^:::\s*$/;

/**
 * Markdown-Transformer für Excalidraw-Zeichnungen.
 *
 * Was: Serialisiert und parst `::: excalidraw <fileName> [=WxH]`-Blöcke.
 * Warum: Bewahrt manuell geänderte Größen über das Speichern und Neuladen hinweg.
 * Wie: Nutzt dieselbe `=WxH`-Konvention wie `IMAGE` (`formatImageMarkdownSize` / `parseImageMarkdownTarget`).
 */
export const EXCALIDRAW = {
	dependencies: [ExcalidrawNode],
	export: (node) => {
		if (!$isExcalidrawNode(node)) return null;
		const size = formatImageMarkdownSize(node.getWidth(), node.getHeight());
		return `::: excalidraw ${node.getFileName()}${size}\n:::`;
	},
	regExpEnd: EXCALIDRAW_END_REG_EXP,
	regExpStart: EXCALIDRAW_START_REG_EXP,
	replace: (rootNode, _children, startMatch) => {
		const {
			src: fileName,
			width,
			height,
		} = parseImageMarkdownTarget(startMatch[1].trim());
		rootNode.append($createExcalidrawNode({ fileName, height, width }));
	},
	type: "multiline-element",
};

/* -------- Mermaid (```mermaid … ```) -------- */

const MERMAID_START_REG_EXP = /^(`{3,})mermaid$/;

function mermaidFenceFor(code, fence) {
	if (!code.includes(fence)) return fence;
	const ticks = code.match(/`{3,}/g);
	if (!ticks) return fence;
	const max = Math.max(...ticks.map((tick) => tick.length));
	return max >= fence.length ? "`".repeat(max + 1) : fence;
}

function exportMermaidMarkdown(code, fence) {
	const opener = mermaidFenceFor(code, fence);
	if (code.length === 0) return `${opener}mermaid\n${opener}`;
	return `${opener}mermaid\n${code}\n${opener}`;
}

export const MERMAID = {
	dependencies: [MermaidNode],
	export: (node) => {
		if (!$isMermaidNode(node)) return null;
		return exportMermaidMarkdown(node.getCode(), node.getFence());
	},
	handleImportAfterStartMatch: ({
		lines,
		rootNode,
		startLineIndex,
		startMatch,
	}) => {
		const fence = startMatch[1];
		const endRegex = new RegExp(`^\`{${fence.length},}$`);
		let endLineIndex = -1;
		for (let i = startLineIndex + 1; i < lines.length; i++) {
			if (endRegex.test(lines[i])) {
				endLineIndex = i;
				break;
			}
		}
		const closed = endLineIndex !== -1;
		const inner = lines.slice(
			startLineIndex + 1,
			closed ? endLineIndex : lines.length,
		);
		rootNode.append($createMermaidNode({ code: inner.join("\n"), fence }));
		return [true, closed ? endLineIndex : lines.length - 1];
	},
	regExpEnd: /^`{3,}$/,
	regExpStart: MERMAID_START_REG_EXP,
	replace: () => false,
	type: "multiline-element",
};

/* -------- Child pages (::: children :::) -------- */

const CHILDREN_START_REG_EXP = /^::: children\s*$/;
const CHILDREN_END_REG_EXP = /^:::\s*$/;

export const CHILDREN = {
	dependencies: [ChildrenDisplayNode],
	export: (node) => {
		if (!$isChildrenDisplayNode(node)) return null;
		return "::: children\n:::";
	},
	regExpEnd: CHILDREN_END_REG_EXP,
	regExpStart: CHILDREN_START_REG_EXP,
	replace: (rootNode) => {
		rootNode.append($createChildrenDisplayNode());
	},
	type: "multiline-element",
};

/*
 * Eigene Blockbreite.
 *
 * `:::width wide` … `:::endwidth` umschließt den inneren Markdown-Block.
 * Der Abschluss ist absichtlich nicht `:::`: Layout (`::: layout` … `:::`)
 * und Excalidraw (`::: excalidraw` … `:::`) dürfen darin stehen, ohne die
 * Hülle vorzeitig zu schließen.
 *
 * Export nutzt $convertToMarkdownString für die Kinder. traverseChildren
 * würde Überschriften, Tabellen und Layouts nur als Text ausgeben.
 */

const BLOCK_WIDTH_START_REG_EXP = /^:::width (readable|wide|full)\s*$/;
const BLOCK_WIDTH_END_REG_EXP = /^:::endwidth\s*$/;

export const BLOCK_WIDTH = {
	dependencies: [BlockWidthNode],
	export: (node) => {
		if (!$isBlockWidthNode(node)) return null;
		const inner = $convertToMarkdownString(WIKI_TRANSFORMERS, node).replace(
			/\s+$/,
			"",
		);
		return `:::width ${node.getWidth()}\n${inner}\n:::endwidth`;
	},
	regExpEnd: BLOCK_WIDTH_END_REG_EXP,
	regExpStart: BLOCK_WIDTH_START_REG_EXP,
	replace: (rootNode, children, startMatch, _endMatch, linesInBetween) => {
		const width = startMatch[1];
		if (!isPageWidth(width)) return false;
		const frame = $createBlockWidthNode(width);
		if (linesInBetween) {
			const markdown = linesInBetween
				.join("\n")
				.replace(/^\n+/, "")
				.replace(/\n+$/, "");
			if (markdown.length > 0) {
				$convertFromMarkdownString(markdown, WIKI_TRANSFORMERS, frame);
			}
		} else if (children) {
			for (const child of children) frame.append(child);
		}
		if (frame.getChildrenSize() === 0) {
			frame.append($createParagraphNode());
		}
		rootNode.append(frame);
	},
	type: "multiline-element",
};

/* -------- Collapsible (<details> / <details open> … </details>) -------- */

const COLLAPSIBLE_START_REG_EXP =
	/^<details(\s+open(?:\s*=\s*(?:""|''|"open"|'open'|"true"|'true'))?)?\s*>\s*$/i;
const COLLAPSIBLE_END_REG_EXP = /^<\/details>\s*$/i;
const COLLAPSIBLE_SUMMARY_REG_EXP = /^<summary>(.*)<\/summary>\s*$/i;
const CODE_FENCE_REG_EXP = /^(`{3,}|~{3,})/;

/**
 * Importiert eine einzelne Markdown-Zeile als Inline-Kinder in einen `CollapsibleTitleNode`.
 *
 * Was: Parst Inline-Formatierungen (Fett, Kursiv, Farben, Links) innerhalb von `<summary>`.
 * Warum: `$convertFromMarkdownString` erzeugt auf Block-Ebene einen Absatz; durch Umhängen
 * seiner Kinder bleiben alle Inline-Formate im `<summary>` erhalten.
 */
function populateCollapsibleTitleFromMarkdown(titleNode, markdown) {
	const trimmed = markdown.trim();
	if (!trimmed) return;
	const staging = $createCollapsibleContentNode();
	$convertFromMarkdownString(trimmed, WIKI_TRANSFORMERS, staging);
	const firstBlock = staging.getFirstChild();
	if (firstBlock && "getChildren" in firstBlock) {
		for (const child of firstBlock.getChildren()) {
			titleNode.append(child);
		}
	}
}

export const COLLAPSIBLE = {
	dependencies: [
		CollapsibleContainerNode,
		CollapsibleTitleNode,
		CollapsibleContentNode,
	],
	export: (node, exportChildren) => {
		if (!$isCollapsibleContainerNode(node)) return null;
		const children = node.getChildren();
		const titleNode = children.find($isCollapsibleTitleNode);
		const contentNode = children.find($isCollapsibleContentNode);

		const openTag = node.getOpen() ? "<details open>" : "<details>";
		// `exportChildren` serialisiert Inline-Kinder des <summary> (inkl. Fett, Farbe, Links).
		const title = titleNode ? exportChildren(titleNode).trim() : "";
		const body = contentNode
			? $convertToMarkdownString(WIKI_TRANSFORMERS, contentNode).replace(
					/\s+$/,
					"",
				)
			: "";

		if (body.length > 0) {
			return `${openTag}\n<summary>${title}</summary>\n\n${body}\n\n</details>`;
		}
		return `${openTag}\n<summary>${title}</summary>\n\n</details>`;
	},
	handleImportAfterStartMatch: ({
		lines,
		rootNode,
		startLineIndex,
		startMatch,
	}) => {
		// Verschachtelte `<details>`-Blöcke und Code-Fences beim Suchen des schließenden
		// `</details>` korrekt mitzählen, damit innere Blöcke den äußeren nicht vorzeitig beenden.
		let depth = 1;
		let activeFenceChar = null;
		let activeFenceLen = 0;
		let endLineIndex = -1;

		for (let i = startLineIndex + 1; i < lines.length; i++) {
			const line = lines[i];
			const fenceMatch = CODE_FENCE_REG_EXP.exec(line);
			if (fenceMatch) {
				const marker = fenceMatch[1];
				if (activeFenceChar === null) {
					activeFenceChar = marker[0];
					activeFenceLen = marker.length;
				} else if (
					marker[0] === activeFenceChar &&
					marker.length >= activeFenceLen &&
					line.trim() === marker
				) {
					activeFenceChar = null;
					activeFenceLen = 0;
				}
				continue;
			}
			if (activeFenceChar !== null) continue;

			if (COLLAPSIBLE_START_REG_EXP.test(line)) {
				depth += 1;
			} else if (COLLAPSIBLE_END_REG_EXP.test(line)) {
				depth -= 1;
				if (depth === 0) {
					endLineIndex = i;
					break;
				}
			}
		}

		const closed = endLineIndex !== -1;
		const innerLines = lines.slice(
			startLineIndex + 1,
			closed ? endLineIndex : lines.length,
		);

		let titleMarkdown = "";
		let bodyStart = 0;
		while (bodyStart < innerLines.length && innerLines[bodyStart].trim() === "") {
			bodyStart += 1;
		}
		if (bodyStart < innerLines.length) {
			const summaryMatch = COLLAPSIBLE_SUMMARY_REG_EXP.exec(
				innerLines[bodyStart],
			);
			if (summaryMatch) {
				titleMarkdown = summaryMatch[1];
				bodyStart += 1;
			}
		}

		// Eine einzelne Trenn-Leerzeile nach `<summary>` bzw. vor `</details>` abstreifen.
		let bodyEnd = innerLines.length;
		if (bodyStart < bodyEnd && innerLines[bodyStart].trim() === "") {
			bodyStart += 1;
		}
		if (bodyEnd > bodyStart && innerLines[bodyEnd - 1].trim() === "") {
			bodyEnd -= 1;
		}

		const bodyMarkdown = innerLines.slice(bodyStart, bodyEnd).join("\n");
		const isOpen = Boolean(startMatch[1]);

		const titleNode = $createCollapsibleTitleNode();
		populateCollapsibleTitleFromMarkdown(titleNode, titleMarkdown);

		const contentNode = $createCollapsibleContentNode();
		if (bodyMarkdown.trim().length > 0) {
			$convertFromMarkdownString(bodyMarkdown, WIKI_TRANSFORMERS, contentNode);
		}
		if (contentNode.getChildrenSize() === 0) {
			contentNode.append($createParagraphNode());
		}

		const container = $createCollapsibleContainerNode(isOpen);
		container.append(titleNode, contentNode);
		rootNode.append(container);

		return [true, closed ? endLineIndex : lines.length - 1];
	},
	regExpEnd: COLLAPSIBLE_END_REG_EXP,
	regExpStart: COLLAPSIBLE_START_REG_EXP,
	replace: () => false,
	type: "multiline-element",
};

/* -------- Web Embed (::: embed <url> :::) -------- */

const EMBED_START_REG_EXP = /^::: embed (.+?)\s*$/;
const EMBED_END_REG_EXP = /^:::\s*$/;

export const EMBED = {
	dependencies: [EmbedNode],
	export: (node) => {
		if (!$isEmbedNode(node)) return null;
		return `::: embed ${node.getUrl()}\n:::`;
	},
	regExpEnd: EMBED_END_REG_EXP,
	regExpStart: EMBED_START_REG_EXP,
	replace: (rootNode, _children, startMatch) => {
		const url = startMatch[1].trim();
		rootNode.append($createEmbedNode({ url }));
	},
	type: "multiline-element",
};

export const WIKI_TRANSFORMERS = [
	TABLE,
	BLOCK_WIDTH,
	COLLAPSIBLE,
	LAYOUT,
	EXCALIDRAW,
	CHILDREN,
	EMBED,
	MERMAID,
	IMAGE,
	TEXT_HIGHLIGHT,
	TEXT_COLOR,
	UNDERLINE,
	CHECK_LIST,
	...ELEMENT_TRANSFORMERS,
	...MULTILINE_ELEMENT_TRANSFORMERS,
	...TEXT_FORMAT_TRANSFORMERS,
	...TEXT_MATCH_TRANSFORMERS,
];
