/**
 * Lexical-Plugin für aufklappbare `<details>`-Blöcke mit geschlossenem Standard-State,
 * sauberer Pfeiltasten-Navigation und Persistenz im Read-Only-Modus.
 *
 * Was:
 * - Registriert `INSERT_COLLAPSIBLE_COMMAND` zum Einfügen neuer `<details>`-Blöcke
 *   (Default-State immer geschlossen: `open = false`).
 * - Sichert über Node-Transforms die Struktur `[CollapsibleTitleNode, CollapsibleContentNode]`.
 * - Steuert Klick- und Space-Verhalten im Edit-Modus (Chevron klappt Vorschau auf/zu,
 *   Klick in den Titel fokussiert den Text, Space klappt nicht ungewollt zu).
 * - Steuert `ArrowDown`/`ArrowUp` symmetrisch durch den Block:
 *   Vorheriger Block ↔ Titel (`<summary>`) ↔ Body (`CollapsibleContentNode`) ↔ Nächster Block.
 * - Speichert im Read-Only-Modus das Auf-/Zuklappen: bei `canEdit` direkt im Lexical-State
 *   (und damit per Debounce in Google Drive / IndexedDB, analog zu `ReadOnlyCheckListPlugin`),
 *   sonst pro Seite in `localStorage`.
 */

import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import {
	$findMatchingParent,
	$insertNodeToNearestRoot,
	mergeRegister,
} from "@lexical/utils";
import {
	$addUpdateTag,
	$createParagraphNode,
	$createTextNode,
	$getNearestNodeFromDOMNode,
	$getRoot,
	$getSelection,
	$isElementNode,
	$isRangeSelection,
	COMMAND_PRIORITY_EDITOR,
	COMMAND_PRIORITY_HIGH,
	createCommand,
	type ElementNode,
	KEY_ARROW_DOWN_COMMAND,
	KEY_ARROW_UP_COMMAND,
	type LexicalCommand,
	type LexicalEditor,
	type LexicalNode,
	SKIP_DOM_SELECTION_TAG,
	SKIP_SELECTION_FOCUS_TAG,
} from "lexical";
import { useEffect } from "react";
import {
	buildCollapsibleSlotKey,
	loadLocalCollapsibleStates,
	saveLocalCollapsibleState,
} from "../lib/collapsibleStorage";
import { $isBlockWidthNode } from "../nodes/BlockWidthNode";
import {
	$createCollapsibleContainerNode,
	$isCollapsibleContainerNode,
	CollapsibleContainerNode,
} from "../nodes/CollapsibleContainerNode";
import {
	$createCollapsibleContentNode,
	$isCollapsibleContentNode,
	CollapsibleContentNode,
} from "../nodes/CollapsibleContentNode";
import {
	$createCollapsibleTitleNode,
	$isCollapsibleTitleNode,
	CollapsibleTitleNode,
} from "../nodes/CollapsibleTitleNode";

/** Command zum Einfügen eines neuen `<details>`-Blocks an der aktuellen Auswahl. */
export const INSERT_COLLAPSIBLE_COMMAND: LexicalCommand<void> = createCommand(
	"INSERT_COLLAPSIBLE_COMMAND",
);

/** Breite der linken Klickzone auf `<summary>` (Chevron-Icon) im Edit-Modus in Pixeln. */
const CHEVRON_HITZONE_PX = 32;

/**
 * Sammelt alle `CollapsibleContainerNode`s des Dokuments in Dokumentreihenfolge.
 *
 * Was: Traversiert den Lexical-Baum tiefenorientiert.
 * Warum: Liefert stabile Indizes für das Laden und Speichern lokaler Read-Only-Zustände.
 */
function $collectCollapsibleContainers(
	root: LexicalNode = $getRoot(),
): CollapsibleContainerNode[] {
	const result: CollapsibleContainerNode[] = [];
	const visit = (node: LexicalNode) => {
		if ($isCollapsibleContainerNode(node)) {
			result.push(node);
		}
		if ("getChildren" in node && typeof node.getChildren === "function") {
			for (const child of node.getChildren() as LexicalNode[]) {
				visit(child);
			}
		}
	};
	visit(root);
	return result;
}

/**
 * Ermittelt den Slot-Schlüssel eines `CollapsibleContainerNode` im Dokument.
 *
 * Was: Bestimmt den 0-basierten Index und den aktuellen Titeltext des Containers.
 * Warum: Ermöglicht das stabile Laden/Speichern lokaler Read-Only-Zustände bei `!canEdit`.
 */
function $getSlotKeyForContainer(
	target: CollapsibleContainerNode,
): string | null {
	const containers = $collectCollapsibleContainers();
	const index = containers.findIndex(
		(container) => container.getKey() === target.getKey(),
	);
	if (index === -1) return null;
	const firstChild = target.getFirstChild();
	const title = $isCollapsibleTitleNode(firstChild)
		? firstChild.getTextContent()
		: "";
	return buildCollapsibleSlotKey(index, title);
}

/**
 * Löst einen `CollapsibleContainerNode` auch dann auf, wenn er in einem `BlockWidthNode` steckt.
 */
function $unwrapCollapsible(
	node: LexicalNode | null | undefined,
): CollapsibleContainerNode | null {
	if ($isCollapsibleContainerNode(node)) return node;
	if ($isBlockWidthNode(node)) {
		const child = node.getFirstChild();
		if ($isCollapsibleContainerNode(child)) return child;
	}
	return null;
}

/**
 * Liefert das äußere Block-Element eines `CollapsibleContainerNode` (inkl. optionalem `BlockWidthNode`).
 *
 * Warum: `getPreviousSibling()`/`getNextSibling()` müssen am `BlockWidthNode` ansetzen,
 * wenn der `<details>`-Block eine eigene Breite hat.
 */
function $outerCollapsibleBlock(
	container: CollapsibleContainerNode,
): LexicalNode {
	const parent = container.getParent();
	return $isBlockWidthNode(parent) ? parent : container;
}

/**
 * Prüft, ob das `<details>`-DOM-Element eines Containers aktuell aufgeklappt ist.
 */
function isCollapsibleDomOpen(
	editor: LexicalEditor,
	container: CollapsibleContainerNode,
): boolean {
	const dom = editor.getElementByKey(container.getKey());
	return dom instanceof HTMLDetailsElement ? dom.open : container.getOpen();
}

/**
 * Prüft, ob `node` im ersten bzw. letzten Block-Zweig innerhalb von `ancestor` liegt.
 *
 * Was: Wandert von `node` hoch zu `ancestor` und prüft für jedes Block-`ElementNode`,
 * ob kein vorheriges (`"first"`) bzw. nächstes (`"last"`) Geschwister existiert.
 * Warum: Funktioniert zuverlässig für Absätze, Listen, Zitate und verschachtelte Blöcke.
 */
function $isAtEdgeBlockOf(
	node: LexicalNode,
	ancestor: ElementNode,
	edge: "first" | "last",
): boolean {
	let current: LexicalNode | null = node;
	while (current !== null && current !== ancestor) {
		if ($isElementNode(current) && !current.isInline()) {
			const sibling =
				edge === "first"
					? current.getPreviousSibling()
					: current.getNextSibling();
			if (sibling !== null) return false;
		}
		current = current.getParent();
	}
	return current === ancestor;
}

/**
 * Findet das nächste umgebende Block-`ElementNode` für die visuelle Zeilenprüfung.
 */
function $nearestBlockElement(node: LexicalNode): ElementNode | null {
	let current: LexicalNode | null = node;
	while (current !== null) {
		if ($isElementNode(current) && !current.isInline()) {
			return current;
		}
		current = current.getParent();
	}
	return null;
}

/**
 * Prüft im DOM, ob der Cursor auf der ersten bzw. letzten sichtbaren Zeile seines
 * aktuellen Blocks steht.
 *
 * Was: Vergleicht das Caret-Rechteck der Browser-Selection mit dem Bounding-Rect
 * des umschließenden Block-Elements.
 * Warum: Bei mehrzeiligen Absätzen soll Pfeil hoch/runter zuerst innerhalb des Absatzes
 * navigieren und erst auf der Randzeile in Titel/Body bzw. den Nachbarblock wechseln.
 */
function isCaretOnEdgeVisualLine(
	editor: LexicalEditor,
	anchorNode: LexicalNode,
	anchorOffset: number,
	edge: "first" | "last",
): boolean {
	const blockNode = $nearestBlockElement(anchorNode);
	if (!blockNode) return true;

	if (typeof window === "undefined") {
		return edge === "first"
			? anchorOffset === 0
			: anchorOffset === anchorNode.getTextContentSize();
	}

	const blockElem = editor.getElementByKey(blockNode.getKey());
	if (!(blockElem instanceof HTMLElement)) return true;

	const domSelection = window.getSelection();
	if (!domSelection || domSelection.rangeCount === 0) return true;

	const range = domSelection.getRangeAt(0);
	const rects = range.getClientRects();
	const caretRect =
		rects.length > 0 ? rects[0] : range.getBoundingClientRect();

	// Leerer Block (z. B. `<p><br></p>`): Browser liefert 0x0-Rect -> einzeilig.
	if (caretRect.width === 0 && caretRect.height === 0) {
		return true;
	}

	const blockRect = blockElem.getBoundingClientRect();
	const style = window.getComputedStyle(blockElem);
	const paddingTop = Number.parseFloat(style.paddingTop) || 0;
	const paddingBottom = Number.parseFloat(style.paddingBottom) || 0;
	const parsedLineHeight = Number.parseFloat(style.lineHeight);
	const lineHeight = Number.isNaN(parsedLineHeight)
		? Math.max(caretRect.height, 16)
		: parsedLineHeight;

	if (edge === "first") {
		return caretRect.top <= blockRect.top + paddingTop + lineHeight * 0.75;
	}
	return caretRect.bottom >= blockRect.bottom - paddingBottom - lineHeight * 0.75;
}

/**
 * Setzt die Auswahl sauber an den Anfang eines Ziel-Blocks (mit `<details>`-Unterstützung).
 */
function $selectStartOfBlock(node: LexicalNode): void {
	const collapsible = $unwrapCollapsible(node);
	if (collapsible) {
		const title = collapsible.getFirstChild();
		if ($isCollapsibleTitleNode(title)) {
			title.selectStart();
			return;
		}
	}
	node.selectStart();
}

/**
 * Setzt die Auswahl sauber ans Ende eines Ziel-Blocks (mit `<details>`-Unterstützung).
 */
function $selectEndOfBlock(editor: LexicalEditor, node: LexicalNode): void {
	const collapsible = $unwrapCollapsible(node);
	if (collapsible) {
		const title = collapsible.getFirstChild();
		const content = title?.getNextSibling();
		if (
			isCollapsibleDomOpen(editor, collapsible) &&
			$isCollapsibleContentNode(content)
		) {
			content.selectEnd();
			return;
		}
		if ($isCollapsibleTitleNode(title)) {
			title.selectEnd();
			return;
		}
	}
	node.selectEnd();
}

/**
 * Synchronisiert den visuellen `dom.open`-Zustand aller `<details>`-Elemente
 * beim Wechsel in den Read-Only-Modus oder beim initialen Laden.
 *
 * Was: Setzt `details.open` für jeden Container auf seinen gespeicherten Zustand
 * (bei `!canEdit` bevorzugt aus `localStorage`, sonst aus `node.getOpen()`).
 * Warum: Im Edit-Modus bleiben Felder zum Tippen aufgeklappt; beim Verlassen des
 * Edit-Modus muss sofort wieder der gespeicherte Zustand (Default: geschlossen) gelten.
 */
function syncReadOnlyDetailsDom(
	editor: LexicalEditor,
	canEdit: boolean,
	fileId: string | undefined,
): void {
	const localStates = canEdit ? {} : loadLocalCollapsibleStates(fileId);
	editor.read(() => {
		const containers = $collectCollapsibleContainers();
		containers.forEach((container, index) => {
			const dom = editor.getElementByKey(container.getKey());
			if (!(dom instanceof HTMLDetailsElement)) return;
			const firstChild = container.getFirstChild();
			const title = $isCollapsibleTitleNode(firstChild)
				? firstChild.getTextContent()
				: "";
			const slotKey = buildCollapsibleSlotKey(index, title);
			const nextOpen =
				!canEdit && slotKey in localStates
					? localStates[slotKey]
					: container.getOpen();
			dom.open = nextOpen;
			dom.setAttribute(
				"data-default-open",
				container.getOpen() ? "true" : "false",
			);
		});
	});
}

export interface CollapsiblePluginProps {
	/** Ob der aktuelle Nutzer Schreibrechte für die Seite besitzt. */
	canEdit: boolean;
	/** Google-Drive-Datei-ID für lokale Read-Only-Speicherung bei `!canEdit`. */
	fileId?: string;
	/** Aktueller Read-Only-Zustand des Editors. */
	readOnly: boolean;
}

/**
 * Plugin für aufklappbare `<details>`-Blöcke im Wiki-Editor.
 */
export default function CollapsiblePlugin({
	canEdit,
	fileId,
	readOnly,
}: CollapsiblePluginProps) {
	const [editor] = useLexicalComposerContext();

	// 1. Node-Transforms, Insert-Command und symmetrische Pfeiltasten-Navigation registrieren.
	useEffect(() => {
		return mergeRegister(
			// Stellt sicher, dass jeder Container exakt [Title, Content] besitzt.
			editor.registerNodeTransform(CollapsibleContainerNode, (node) => {
				const children = node.getChildren();
				if (
					children.length !== 2 ||
					!$isCollapsibleTitleNode(children[0]) ||
					!$isCollapsibleContentNode(children[1])
				) {
					for (const child of children) {
						node.insertBefore(child);
					}
					node.remove();
				}
			}),
			// Isolierte Content-Nodes auspacken oder leere mit Absatz füllen.
			editor.registerNodeTransform(CollapsibleContentNode, (node) => {
				const parent = node.getParent();
				if (!$isCollapsibleContainerNode(parent)) {
					for (const child of node.getChildren()) {
						node.insertBefore(child);
					}
					node.remove();
					return;
				}
				if (node.isEmpty()) {
					node.append($createParagraphNode());
				}
			}),
			// Isolierte Title-Nodes wieder in normale Absätze umwandeln.
			editor.registerNodeTransform(CollapsibleTitleNode, (node) => {
				const parent = node.getParent();
				if (!$isCollapsibleContainerNode(parent)) {
					const paragraph = $createParagraphNode();
					for (const child of node.getChildren()) {
						paragraph.append(child);
					}
					node.replace(paragraph);
				}
			}),
			// Pfeil runter: Vorheriger Block -> Titel -> Body -> Nächster Block.
			editor.registerCommand(
				KEY_ARROW_DOWN_COMMAND,
				(event) => {
					if (
						!editor.isEditable() ||
						!event ||
						event.shiftKey ||
						event.altKey ||
						event.metaKey ||
						event.ctrlKey
					) {
						return false;
					}
					const selection = $getSelection();
					if (!$isRangeSelection(selection) || !selection.isCollapsed()) {
						return false;
					}

					const anchorNode = selection.anchor.getNode();
					const anchorOffset = selection.anchor.offset;

					// Fall 1: Im Titel (<summary>) -> in den Body (oder dahinter, falls zugeklappt).
					const titleNode = $findMatchingParent(
						anchorNode,
						$isCollapsibleTitleNode,
					);
					if (titleNode) {
						if (
							!isCaretOnEdgeVisualLine(
								editor,
								anchorNode,
								anchorOffset,
								"last",
							)
						) {
							return false;
						}
						const container = titleNode.getParent();
						if (!$isCollapsibleContainerNode(container)) return false;

						const content = titleNode.getNextSibling();
						if (
							isCollapsibleDomOpen(editor, container) &&
							$isCollapsibleContentNode(content)
						) {
							event.preventDefault();
							content.selectStart();
							return true;
						}

						event.preventDefault();
						const outer = $outerCollapsibleBlock(container);
						const next = outer.getNextSibling();
						if (next !== null) {
							$selectStartOfBlock(next);
						} else {
							const paragraph = $createParagraphNode();
							outer.insertAfter(paragraph);
							paragraph.select();
						}
						return true;
					}

					// Fall 2: Am Ende des Bodys -> zum nächsten Element nach dem <details>.
					const contentNode = $findMatchingParent(
						anchorNode,
						$isCollapsibleContentNode,
					);
					if (
						contentNode &&
						$isAtEdgeBlockOf(anchorNode, contentNode, "last") &&
						isCaretOnEdgeVisualLine(editor, anchorNode, anchorOffset, "last")
					) {
						const container = contentNode.getParent();
						if ($isCollapsibleContainerNode(container)) {
							event.preventDefault();
							const outer = $outerCollapsibleBlock(container);
							const next = outer.getNextSibling();
							if (next !== null) {
								$selectStartOfBlock(next);
							} else {
								const paragraph = $createParagraphNode();
								outer.insertAfter(paragraph);
								paragraph.select();
							}
							return true;
						}
					}

					// Fall 3: Im Block unmittelbar vor einem <details> -> in dessen Titel.
					const topBlock = anchorNode.getTopLevelElement();
					if (
						topBlock &&
						$isElementNode(topBlock) &&
						$isAtEdgeBlockOf(anchorNode, topBlock, "last") &&
						isCaretOnEdgeVisualLine(editor, anchorNode, anchorOffset, "last")
					) {
						const next = topBlock.getNextSibling();
						const nextCollapsible = $unwrapCollapsible(next);
						if (nextCollapsible) {
							event.preventDefault();
							$selectStartOfBlock(nextCollapsible);
							return true;
						}
					}

					return false;
				},
				COMMAND_PRIORITY_HIGH,
			),
			// Pfeil hoch: Nächster Block -> Body -> Titel -> Vorheriger Block.
			editor.registerCommand(
				KEY_ARROW_UP_COMMAND,
				(event) => {
					if (
						!editor.isEditable() ||
						!event ||
						event.shiftKey ||
						event.altKey ||
						event.metaKey ||
						event.ctrlKey
					) {
						return false;
					}
					const selection = $getSelection();
					if (!$isRangeSelection(selection) || !selection.isCollapsed()) {
						return false;
					}

					const anchorNode = selection.anchor.getNode();
					const anchorOffset = selection.anchor.offset;

					// Fall 1: Am Anfang des Bodys -> zurück in den Titel (<summary>).
					const contentNode = $findMatchingParent(
						anchorNode,
						$isCollapsibleContentNode,
					);
					if (
						contentNode &&
						$isAtEdgeBlockOf(anchorNode, contentNode, "first") &&
						isCaretOnEdgeVisualLine(editor, anchorNode, anchorOffset, "first")
					) {
						const title = contentNode.getPreviousSibling();
						if ($isCollapsibleTitleNode(title)) {
							event.preventDefault();
							title.selectEnd();
							return true;
						}
					}

					// Fall 2: Im Titel (<summary>) -> zum vorherigen Element vor dem <details>.
					const titleNode = $findMatchingParent(
						anchorNode,
						$isCollapsibleTitleNode,
					);
					if (
						titleNode &&
						isCaretOnEdgeVisualLine(editor, anchorNode, anchorOffset, "first")
					) {
						const container = titleNode.getParent();
						if ($isCollapsibleContainerNode(container)) {
							event.preventDefault();
							const outer = $outerCollapsibleBlock(container);
							const prev = outer.getPreviousSibling();
							if (prev !== null) {
								$selectEndOfBlock(editor, prev);
							} else {
								const paragraph = $createParagraphNode();
								outer.insertBefore(paragraph);
								paragraph.select();
							}
							return true;
						}
					}

					// Fall 3: Im Block unmittelbar nach einem <details> -> ans Ende des Bodys (bzw. Titels).
					const topBlock = anchorNode.getTopLevelElement();
					if (
						topBlock &&
						$isElementNode(topBlock) &&
						$isAtEdgeBlockOf(anchorNode, topBlock, "first") &&
						isCaretOnEdgeVisualLine(editor, anchorNode, anchorOffset, "first")
					) {
						const prev = topBlock.getPreviousSibling();
						const prevCollapsible = $unwrapCollapsible(prev);
						if (prevCollapsible) {
							event.preventDefault();
							$selectEndOfBlock(editor, prevCollapsible);
							return true;
						}
					}

					return false;
				},
				COMMAND_PRIORITY_HIGH,
			),
			// Einfüge-Command für Toolbar, Slash-Menü und +-Block-Picker.
			editor.registerCommand(
				INSERT_COLLAPSIBLE_COMMAND,
				() => {
					editor.update(() => {
						const selection = $getSelection();
						const selectedText =
							$isRangeSelection(selection) && !selection.isCollapsed()
								? selection.getTextContent().trim()
								: "";

						const title = $createCollapsibleTitleNode();
						if (selectedText) {
							title.append($createTextNode(selectedText));
						}
						const content = $createCollapsibleContentNode().append(
							$createParagraphNode(),
						);
						// Default-State immer geschlossen (`false`), im Edit-Modus aber visuell offen.
						const container = $createCollapsibleContainerNode(false).append(
							title,
							content,
						);
						$insertNodeToNearestRoot(container);
						title.selectEnd();
					});
					return true;
				},
				COMMAND_PRIORITY_EDITOR,
			),
		);
	}, [editor]);

	// 2. DOM-Click- & Toggle-Handling für Edit-Modus und Read-Only-Persistenz.
	useEffect(() => {
		const onClick = (event: MouseEvent) => {
			const target = event.target;
			if (!(target instanceof Element)) return;
			const summary = target.closest("summary.lexical-collapsible-title");
			if (!(summary instanceof HTMLElement)) return;
			const details = summary.parentElement;
			if (!(details instanceof HTMLDetailsElement)) return;

			if (editor.isEditable()) {
				// Tastatur-synthetisierte Klicks (z. B. Space in <summary>) immer abfangen,
				// damit Tippen im Titel nicht das Feld zuklappt.
				if (event.detail === 0) {
					event.preventDefault();
					return;
				}
				const rect = summary.getBoundingClientRect();
				const clickedChevron = event.clientX - rect.left <= CHEVRON_HITZONE_PX;
				event.preventDefault();
				if (clickedChevron) {
					details.open = !details.open;
				}
				return;
			}

			// Read-Only-Modus: Links im Titel normal folgen lassen, sonst nativen Toggle
			// übernehmen und anschließend speichern.
			if (target.closest("a")) return;
			event.preventDefault();
			const nextOpen = !details.open;
			details.open = nextOpen;

			if (canEdit) {
				editor.update(() => {
					const node = $getNearestNodeFromDOMNode(details);
					if ($isCollapsibleContainerNode(node)) {
						$addUpdateTag(SKIP_SELECTION_FOCUS_TAG);
						$addUpdateTag(SKIP_DOM_SELECTION_TAG);
						node.setOpen(nextOpen);
					}
				});
			} else {
				let slotKey: string | null = null;
				editor.read(() => {
					const node = $getNearestNodeFromDOMNode(details);
					if ($isCollapsibleContainerNode(node)) {
						slotKey = $getSlotKeyForContainer(node);
					}
				});
				if (slotKey) {
					saveLocalCollapsibleState(fileId, slotKey, nextOpen);
				}
			}
		};

		const onKeyUp = (event: KeyboardEvent) => {
			if (!editor.isEditable()) return;
			if (event.key !== " ") return;
			const target = event.target;
			if (
				target instanceof Element &&
				target.closest("summary.lexical-collapsible-title")
			) {
				// Verhindert natives Chrome/Firefox-Toggle bei Leerzeichen im editierbaren <summary>.
				event.preventDefault();
			}
		};

		return editor.registerRootListener((rootElement, prevRoot) => {
			prevRoot?.removeEventListener("click", onClick, true);
			prevRoot?.removeEventListener("keyup", onKeyUp, true);
			rootElement?.addEventListener("click", onClick, true);
			rootElement?.addEventListener("keyup", onKeyUp, true);
		});
	}, [canEdit, editor, fileId]);

	// 3. Beim Wechsel nach Read-Only (und beim Initial-Render in Read-Only) den
	//    gespeicherten Zustand sauber ins DOM übertragen.
	useEffect(() => {
		if (readOnly) {
			syncReadOnlyDetailsDom(editor, canEdit, fileId);
		}
	}, [canEdit, editor, fileId, readOnly]);

	return null;
}
