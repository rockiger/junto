import { $isLinkNode } from "@lexical/link";
import { $createTextNode, $getNodeByKey, type NodeKey } from "lexical";
import { parseWikiPageId } from "../lib/classifyLinkUrl";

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
