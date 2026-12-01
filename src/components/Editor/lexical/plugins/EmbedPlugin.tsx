/**
 * Lexical-Plugin zum Einfügen von `EmbedNode`-Blöcken über `INSERT_EMBED_COMMAND`.
 *
 * Was: Registriert das zentrale Einfüge-Command für externe Web-Embeds.
 * Warum: Entkoppelt Toolbar, Slash-Menü, `+`-Block-Picker und Link-Konvertierung
 * von der konkreten Node-Erzeugung und Cursor-Positionierung.
 * Wie: Validiert die URL über `parseEmbedUrl`, hängt den `EmbedNode` über
 * `$insertNodeToNearestRoot` ein und stellt sicher, dass am Dokumentende ein
 * Absatz zum Weiterschreiben folgt.
 */

import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { $insertNodeToNearestRoot } from "@lexical/utils";
import {
	$createParagraphNode,
	COMMAND_PRIORITY_EDITOR,
	createCommand,
	type LexicalCommand,
} from "lexical";
import { useEffect } from "react";
import { parseEmbedUrl } from "../lib/embedProviders";
import { $createEmbedNode } from "../nodes/EmbedNode";

/** Command zum Einfügen eines Embed-Blocks für die übergebene URL. */
export const INSERT_EMBED_COMMAND: LexicalCommand<string> = createCommand(
	"INSERT_EMBED_COMMAND",
);

/**
 * Registriert `INSERT_EMBED_COMMAND` am aktuellen Lexical-Editor.
 */
export default function EmbedPlugin() {
	const [editor] = useLexicalComposerContext();

	useEffect(() => {
		return editor.registerCommand(
			INSERT_EMBED_COMMAND,
			(rawUrl) => {
				const parsed = parseEmbedUrl(rawUrl);
				if (!parsed) return false;

				editor.update(() => {
					const embedNode = $createEmbedNode({ url: parsed.originalUrl });
					$insertNodeToNearestRoot(embedNode);
					if (embedNode.getNextSibling() === null) {
						const trailing = $createParagraphNode();
						embedNode.insertAfter(trailing);
						trailing.selectStart();
					}
				});
				return true;
			},
			COMMAND_PRIORITY_EDITOR,
		);
	}, [editor]);

	return null;
}
