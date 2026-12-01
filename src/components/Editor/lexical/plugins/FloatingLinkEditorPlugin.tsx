import { $isLinkNode } from "@lexical/link";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { $findMatchingParent } from "@lexical/utils";
import { useRouter } from "@tanstack/react-router";
import {
	$getNearestNodeFromDOMNode,
	$getSelection,
	$isRangeSelection,
	type LexicalEditor,
	type NodeKey,
} from "lexical";
import { Tooltip } from "components/gsuite-components/tooltip";
import LinkVariantOffIcon from "mdi-react/LinkVariantOffIcon";
import PencilIcon from "mdi-react/PencilIcon";
import PlayBoxOutlineIcon from "mdi-react/PlayBoxOutlineIcon";
import {
	type MouseEvent as ReactMouseEvent,
	useEffect,
	useRef,
	useState,
} from "react";
import { Button, Dialog, Popover } from "react-aria-components";
import { parseWikiPageId } from "../lib/classifyLinkUrl";
import { parseEmbedUrl } from "../lib/embedProviders";
import type { LinkItem, LinkModalHandle } from "../link-modal";
import { LinkModal } from "../link-modal";
import {
	$convertLinkNodeToEmbed,
	$editLinkNode,
	$removeLinkNode,
	linkPopupHref,
} from "./linkNodeEdit";

const ICON_BUTTON_CLASS =
	"flex size-8 shrink-0 items-center justify-center rounded-md text-fg-muted outline-none hover:bg-surface-hover hover:text-fg-default data-focus-visible:shadow-focus";

interface OpenLink {
	href: string;
	key: NodeKey;
	text: string;
}

/**
 * Klick auf einen Link im Editmodus öffnet dieses Popup, statt die URL
 * sofort zu laden. So kann man den Link öffnen, die Bezeichnung und URL
 * ändern oder nur die Verlinkung entfernen.
 */
export interface FloatingLinkEditorPluginProps {
	items: LinkItem[];
}

function anchorFromClick(event: MouseEvent): HTMLAnchorElement | null {
	const target = event.target;
	const element =
		target instanceof Element
			? target
			: target instanceof Node
				? target.parentElement
				: null;
	const anchor = element?.closest("a");
	return anchor instanceof HTMLAnchorElement ? anchor : null;
}

function readLinkFromAnchor(
	editor: LexicalEditor,
	anchor: HTMLAnchorElement,
): OpenLink | null {
	// editor.read setzt den aktiven Editor. getEditorState().read lässt ihn
	// null, und $getNearestNodeFromDOMNode findet den Link-Knoten dann nicht.
	return editor.read(() => {
		const domNode = $getNearestNodeFromDOMNode(anchor);
		if (!domNode) return null;
		const linkNode = $isLinkNode(domNode)
			? domNode
			: $findMatchingParent(domNode, $isLinkNode);
		if (!$isLinkNode(linkNode)) return null;
		return {
			href: linkNode.getURL(),
			key: linkNode.getKey(),
			text: linkNode.getTextContent(),
		};
	});
}

export default function FloatingLinkEditorPlugin({
	items,
}: FloatingLinkEditorPluginProps) {
	const [editor] = useLexicalComposerContext();
	const router = useRouter();
	const anchorRef = useRef<HTMLAnchorElement | null>(null);
	const modalRef = useRef<LinkModalHandle>(null);
	const [link, setLink] = useState<OpenLink | null>(null);

	useEffect(() => {
		const onClick = (event: MouseEvent) => {
			if (!editor.isEditable()) return;
			if (event.button !== 0) return;
			if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
				return;
			}

			const anchor = anchorFromClick(event);
			const root = editor.getRootElement();
			if (!anchor || !root?.contains(anchor)) return;
			if (anchor.closest("[data-children-display]")) return;

			const next = readLinkFromAnchor(editor, anchor);
			if (!next) return;

			// Im Editmodus nie direkt folgen. Eine bestehende Textauswahl
			// bleibt erhalten, das Popup öffnet nur bei einem einfachen Klick.
			event.preventDefault();
			event.stopPropagation();

			const selection = editor.read($getSelection);
			if ($isRangeSelection(selection) && !selection.isCollapsed()) return;

			anchorRef.current = anchor;
			setLink(next);
		};

		return editor.registerRootListener((rootElement, prevRoot) => {
			prevRoot?.removeEventListener("click", onClick, true);
			rootElement?.addEventListener("click", onClick, true);
		});
	}, [editor]);

	const close = () => setLink(null);

	const onFollow = (event: ReactMouseEvent<HTMLAnchorElement>) => {
		if (!link) return;
		if (
			event.metaKey ||
			event.ctrlKey ||
			event.shiftKey ||
			event.altKey ||
			event.button !== 0
		) {
			close();
			return;
		}
		const pageId = parseWikiPageId(link.href);
		if (pageId) {
			event.preventDefault();
			router.navigate({ to: "/page/$id", params: { id: pageId } });
		}
		close();
	};

	const onEdit = async () => {
		if (!link) return;
		const current = link;
		close();
		try {
			const result = await modalRef.current?.show(current.text, current.href);
			if (!result?.href) return;
			editor.update(() => {
				$editLinkNode(current.key, result.href, result.text);
			});
		} catch {
			// Dialog abgebrochen
		}
		editor.focus();
	};

	const onRemove = () => {
		if (!link) return;
		const nodeKey = link.key;
		close();
		editor.update(() => {
			$removeLinkNode(nodeKey);
		});
		editor.focus();
	};

	const wikiPageId = link ? parseWikiPageId(link.href) : null;
	const openHref = link ? linkPopupHref(link.href) : null;
	const embedMatch = link ? parseEmbedUrl(link.href) : null;

	const onConvertToEmbed = () => {
		if (!link || !embedMatch) return;
		const nodeKey = link.key;
		const targetUrl = embedMatch.originalUrl;
		close();
		editor.update(() => {
			$convertLinkNodeToEmbed(nodeKey, targetUrl);
		});
		editor.focus();
	};

	return (
		<>
			<Popover
				triggerRef={anchorRef}
				isOpen={link !== null}
				onOpenChange={(open) => {
					if (!open) close();
				}}
				placement="bottom"
				offset={6}
				className="z-1000 rounded-md border border-edge bg-surface-paper shadow-lg outline-none"
			>
				<Dialog
					aria-label="Link"
					className="flex max-w-sm items-center gap-0.5 p-1 outline-none"
				>
					{openHref ? (
						<a
							href={openHref}
							target={wikiPageId ? undefined : "_blank"}
							rel={wikiPageId ? undefined : "noopener noreferrer"}
							onClick={onFollow}
							className="block max-w-64 truncate px-2 py-1 text-sm text-accent underline outline-none data-focus-visible:shadow-focus"
							title={link?.href}
						>
							{link?.href}
						</a>
					) : (
						<span
							className="block max-w-64 truncate px-2 py-1 text-sm text-fg-muted"
							title={link?.href}
						>
							{link?.href}
						</span>
					)}
					{embedMatch && (
						<Tooltip content={`Convert to ${embedMatch.providerLabel} embed`}>
							<Button
								aria-label={`Convert to ${embedMatch.providerLabel} embed`}
								className={ICON_BUTTON_CLASS}
								onPress={onConvertToEmbed}
							>
								<PlayBoxOutlineIcon className="size-[18px]" />
							</Button>
						</Tooltip>
					)}
					<Button
						aria-label="Edit link"
						className={ICON_BUTTON_CLASS}
						onPress={onEdit}
					>
						<PencilIcon className="size-[18px]" />
					</Button>
					<Button
						aria-label="Remove link"
						className={ICON_BUTTON_CLASS}
						onPress={onRemove}
					>
						<LinkVariantOffIcon className="size-[18px]" />
					</Button>
				</Dialog>
			</Popover>
			<LinkModal ref={modalRef} items={items} />
		</>
	);
}
