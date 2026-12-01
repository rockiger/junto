import { $isLinkNode } from "@lexical/link";
import {
	$createParagraphNode,
	$createTextNode,
	$getNodeByKey,
	type NodeKey,
} from "lexical";
import { parseWikiPageId } from "../lib/classifyLinkUrl";
import { $createEmbedNode } from "../nodes/EmbedNode";

/**
 * Href für die Öffnen-Aktion im Link-Popup. Wiki-URLs werden auf
 * `/page/{id}` normalisiert. `javascript:` und protokoll-relative URLs
 * bleiben leer, damit das Popup sie nicht als klickbaren Link ausgibt.
 */
export function linkPopupHref(href: string): string | null {
	const pageId = parseWikiPageId(href);
	if (pageId) return `/page/${pageId}`;
	const trimmed = href.trim();
	if (/^(https?:|mailto:|tel:|sms:)/i.test(trimmed)) return trimmed;
	if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
	return null;
}

/**
 * Schreibt URL und sichtbaren Text eines bestehenden Links.
 * Muss innerhalb von `editor.update` laufen.
 */
export function $editLinkNode(
	nodeKey: NodeKey,
	href: string,
	text: string,
): boolean {
	const node = $getNodeByKey(nodeKey);
	if (!$isLinkNode(node)) return false;
	node.setURL(href);
	if (text && text !== node.getTextContent()) {
		// Zuerst den neuen Text anhängen. clear() würde das letzte Kind
		// entfernen und Lexical hängt dann den leeren Inline-Link ab.
		const replacement = $createTextNode(text);
		node.append(replacement);
		for (const child of node.getChildren()) {
			if (child.getKey() !== replacement.getKey()) child.remove();
		}
	}
	return true;
}

/**
 * Entfernt nur die Verlinkung und lässt den bisherigen Text stehen.
 * Muss innerhalb von `editor.update` laufen.
 */
export function $removeLinkNode(nodeKey: NodeKey): boolean {
	const node = $getNodeByKey(nodeKey);
	if (!$isLinkNode(node)) return false;
	for (const child of node.getChildren()) {
		node.insertBefore(child);
	}
	node.remove();
	return true;
}

/**
 * Wandelt einen bestehenden Link-Knoten in einen `EmbedNode`-Block um.
 *
 * Was: Ersetzt den umschließenden Block direkt durch das Embed, wenn der Link der
 * einzige Inhalt der Zeile ist; andernfalls entfernt es den Inline-Link und fügt
 * das Embed direkt nach dem aktuellen Block ein.
 * Warum: Beim Einfügen einer YouTube-/X-/Instagram-URL erzeugt `PasteLinkPlugin`
 * bewusst zunächst einen Link; per Klick im Link-Popover kann der Nutzer ihn
 * ohne Umweg in ein Embed verwandeln.
 */
export function $convertLinkNodeToEmbed(
	nodeKey: NodeKey,
	embedUrl: string,
): boolean {
	const linkNode = $getNodeByKey(nodeKey);
	if (!$isLinkNode(linkNode)) return false;

	const parentBlock = linkNode.getTopLevelElement();
	if (!parentBlock) return false;

	const embedNode = $createEmbedNode({ url: embedUrl });
	const isOnlyContent =
		parentBlock.getTextContent().trim() === linkNode.getTextContent().trim();

	if (isOnlyContent) {
		parentBlock.replace(embedNode);
	} else {
		linkNode.remove();
		parentBlock.insertAfter(embedNode);
	}

	if (embedNode.getNextSibling() === null) {
		const trailing = $createParagraphNode();
		embedNode.insertAfter(trailing);
		trailing.selectStart();
	}
	return true;
}
