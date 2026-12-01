/**
 * React-Renderer für `EmbedNode` (YouTube, X.com, Instagram, Vimeo, Figma, Loom, CodePen).
 *
 * Was: Rendert das passende Embed-Widget (Iframe oder X-Tweet-Widget), bietet eine
 * kompakte Kopfzeile mit Anbieter-Badge und Original-Link sowie im Edit-Modus Aktionen
 * zum Ändern der URL oder Löschen des Blocks.
 * Warum: X.com blockiert Standard-Iframes und benötigt `widgets.js`, während
 * Privacy-/Offline-Situationen einen sauberen Fallback brauchen, damit Inhalte nie
 * einfach verschwinden.
 * Wie: Bindet `useLexicalNodeSelection` für Fokus-Rahmen und Backspace/Delete ein und
 * lädt das X-Script einmalig als Singleton-Promise bei Bedarf.
 */

import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { useLexicalEditable } from "@lexical/react/useLexicalEditable";
import { useLexicalNodeSelection } from "@lexical/react/useLexicalNodeSelection";
import { mergeRegister } from "@lexical/utils";
import clsx from "clsx";
import {
	$getNodeByKey,
	$getSelection,
	$isNodeSelection,
	COMMAND_PRIORITY_LOW,
	KEY_BACKSPACE_COMMAND,
	KEY_DELETE_COMMAND,
	type NodeKey,
} from "lexical";
import OpenInNewIcon from "mdi-react/OpenInNewIcon";
import PencilIcon from "mdi-react/PencilIcon";
import TrashCanOutlineIcon from "mdi-react/TrashCanOutlineIcon";
import WebIcon from "mdi-react/WebIcon";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "react-aria-components";
import { EmbedUrlModal, type EmbedUrlModalHandle } from "../embed-url-modal";
import { type ParsedEmbed, parseEmbedUrl } from "../lib/embedProviders";
import { $isEmbedNode } from "./EmbedNode";

interface TwitterWidgetsApi {
	widgets?: {
		createTweet: (
			tweetId: string,
			container: HTMLElement,
			options?: Record<string, unknown>,
		) => Promise<HTMLElement | undefined>;
	};
}

declare global {
	interface Window {
		twttr?: TwitterWidgetsApi;
	}
}

let twitterScriptPromise: Promise<TwitterWidgetsApi | null> | null = null;

/**
 * Lädt X'/Twitters `widgets.js` einmalig pro Browser-Session nach.
 *
 * Was: Fügt das offizielle Embed-Script asynchron in `<head>` ein und gibt die
 * `window.twttr`-API zurück.
 * Warum: X.com blockiert reguläre `<iframe>`-Einbettungen per `X-Frame-Options`,
 * erlaubt aber clientseitiges Einbetten einzelner Posts über `twttr.widgets.createTweet`
 * ganz ohne eigenen Backend-Proxy.
 */
function loadTwitterWidgets(): Promise<TwitterWidgetsApi | null> {
	if (typeof window === "undefined") return Promise.resolve(null);
	if (window.twttr?.widgets?.createTweet) {
		return Promise.resolve(window.twttr);
	}
	if (twitterScriptPromise) return twitterScriptPromise;

	twitterScriptPromise = new Promise((resolve) => {
		const existing = document.querySelector<HTMLScriptElement>(
			'script[src="https://platform.twitter.com/widgets.js"]',
		);
		if (existing) {
			existing.addEventListener("load", () => resolve(window.twttr ?? null), {
				once: true,
			});
			existing.addEventListener("error", () => resolve(null), { once: true });
			return;
		}

		const script = document.createElement("script");
		script.src = "https://platform.twitter.com/widgets.js";
		script.async = true;
		script.onload = () => resolve(window.twttr ?? null);
		script.onerror = () => resolve(null);
		document.head.appendChild(script);
	});

	return twitterScriptPromise;
}

/**
 * Subkomponente zum Rendern eines einzelnen X.com-Posts mit Fallback-Karte.
 *
 * Was: Ruft `twttr.widgets.createTweet` mit `dnt: true` auf und blendet bei Blockierung
 * oder Ladefehler einen klaren Link auf den Original-Post ein.
 * Warum: Tracking-Blocker oder Offline-Zustände dürfen nicht zu einer leeren weißen Box führen.
 */
function XPostEmbed({ embed }: { embed: ParsedEmbed }) {
	const hostRef = useRef<HTMLDivElement>(null);
	const [status, setStatus] = useState<"loading" | "ready" | "fallback">(
		"loading",
	);

	useEffect(() => {
		let cancelled = false;
		const container = hostRef.current;
		if (!container) return;

		container.innerHTML = "";
		setStatus("loading");

		void loadTwitterWidgets().then(async (twttr) => {
			if (cancelled || !container) return;
			if (!twttr?.widgets?.createTweet) {
				setStatus("fallback");
				return;
			}
			try {
				const rendered = await twttr.widgets.createTweet(embed.id, container, {
					align: "center",
					dnt: true,
				});
				if (cancelled) return;
				setStatus(rendered ? "ready" : "fallback");
			} catch {
				if (!cancelled) setStatus("fallback");
			}
		});

		return () => {
			cancelled = true;
		};
	}, [embed.id]);

	return (
		<div className="lexical-embed-x">
			<div ref={hostRef} />
			{status === "loading" && (
				<div className="lexical-embed-placeholder">Loading post from X…</div>
			)}
			{status === "fallback" && (
				<div className="lexical-embed-fallback">
					<p className="m-0 text-sm text-fg-default">
						This X post could not be embedded (for example due to a browser
						privacy blocker or offline mode).
					</p>
					<a
						className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-accent underline"
						href={embed.originalUrl}
						rel="noopener noreferrer"
						target="_blank"
					>
						<span>Open post on X</span>
						<OpenInNewIcon className="size-3.5" />
					</a>
				</div>
			)}
		</div>
	);
}

/**
 * Fallback-Karte, falls eine manuell eingetragene `::: embed`-URL nicht mehr erkannt wird.
 */
function UnsupportedEmbedCard({ url }: { url: string }) {
	return (
		<div className="lexical-embed-fallback">
			<div className="flex items-center gap-2 text-sm font-medium text-fg-default">
				<WebIcon className="size-4 shrink-0 text-fg-muted" />
				<span>External link</span>
			</div>
			<a
				className="mt-1 inline-flex items-center gap-1 break-all text-sm text-accent underline"
				href={url}
				rel="noopener noreferrer"
				target="_blank"
			>
				<span>{url}</span>
				<OpenInNewIcon className="size-3.5 shrink-0" />
			</a>
		</div>
	);
}

interface EmbedComponentProps {
	nodeKey: NodeKey;
	url: string;
}

/**
 * Hauptkomponente für `EmbedNode` innerhalb des Lexical-Editors.
 */
export default function EmbedComponent({ nodeKey, url }: EmbedComponentProps) {
	const [editor] = useLexicalComposerContext();
	const isEditable = useLexicalEditable();
	const [isSelected, setSelected, clearSelection] =
		useLexicalNodeSelection(nodeKey);
	const editModalRef = useRef<EmbedUrlModalHandle>(null);

	const embed = parseEmbedUrl(url);

	const onDelete = useCallback(
		(event: KeyboardEvent) => {
			if (!isEditable) return false;
			const selection = $getSelection();
			if (isSelected && $isNodeSelection(selection)) {
				event.preventDefault();
				const node = $getNodeByKey(nodeKey);
				if ($isEmbedNode(node)) {
					node.remove();
					return true;
				}
			}
			return false;
		},
		[isEditable, isSelected, nodeKey],
	);

	useEffect(() => {
		return mergeRegister(
			editor.registerCommand(
				KEY_DELETE_COMMAND,
				onDelete,
				COMMAND_PRIORITY_LOW,
			),
			editor.registerCommand(
				KEY_BACKSPACE_COMMAND,
				onDelete,
				COMMAND_PRIORITY_LOW,
			),
		);
	}, [editor, onDelete]);

	const handleSelectFrame = () => {
		if (!isEditable) return;
		clearSelection();
		setSelected(true);
	};

	const handleEditUrl = async () => {
		try {
			const nextUrl = await editModalRef.current?.show(url);
			if (!nextUrl || nextUrl === url) return;
			editor.update(() => {
				const node = $getNodeByKey(nodeKey);
				if ($isEmbedNode(node)) {
					node.setUrl(nextUrl);
				}
			});
		} catch {
			// Dialog abgebrochen
		}
		editor.focus();
	};

	const handleRemove = () => {
		editor.update(() => {
			const node = $getNodeByKey(nodeKey);
			if ($isEmbedNode(node)) {
				node.remove();
			}
		});
		editor.focus();
	};

	return (
		<>
			<div
				className={clsx(
					"lexical-embed-card",
					isEditable && isSelected && "lexical-embed-card--selected",
				)}
				onClick={handleSelectFrame}
				style={
					embed?.maxWidth ? { maxWidth: `${embed.maxWidth}px` } : undefined
				}
			>
				<div className="lexical-embed-header">
					<span className="inline-flex items-center gap-1.5 text-xs font-medium text-fg-muted">
						<WebIcon className="size-3.5 shrink-0" />
						<span>{embed?.providerLabel ?? "Embed"}</span>
					</span>
					<div className="flex items-center gap-1">
						<a
							aria-label={`Open ${embed?.providerLabel ?? "link"} in new tab`}
							className="inline-flex size-7 items-center justify-center rounded-md text-fg-muted no-underline transition-colors hover:bg-surface-hover hover:text-fg-default"
							href={embed?.originalUrl ?? url}
							onClick={(event) => event.stopPropagation()}
							rel="noopener noreferrer"
							target="_blank"
							title="Open original"
						>
							<OpenInNewIcon className="size-4" />
						</a>
						{isEditable && (
							<>
								<Button
									aria-label="Edit embed URL"
									className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-fg-muted outline-none transition-colors hover:bg-surface-hover hover:text-fg-default data-focus-visible:shadow-focus"
									onPress={handleEditUrl}
									type="button"
								>
									<PencilIcon className="size-4" />
								</Button>
								<Button
									aria-label="Remove embed"
									className="inline-flex size-7 cursor-pointer items-center justify-center rounded-md text-fg-muted outline-none transition-colors hover:bg-surface-hover hover:text-danger data-focus-visible:shadow-focus"
									onPress={handleRemove}
									type="button"
								>
									<TrashCanOutlineIcon className="size-4" />
								</Button>
							</>
						)}
					</div>
				</div>

				<div className="lexical-embed-body">
					{!embed ? (
						<UnsupportedEmbedCard url={url} />
					) : embed.provider === "x" ? (
						<XPostEmbed embed={embed} />
					) : (
						<div
							className="lexical-embed-frame-wrap"
							style={
								embed.aspectRatio
									? { aspectRatio: embed.aspectRatio }
									: { height: `${embed.height ?? 420}px` }
							}
						>
							<iframe
								allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
								allowFullScreen
								className="lexical-embed-iframe"
								loading="lazy"
								referrerPolicy="strict-origin-when-cross-origin"
								src={embed.embedUrl}
								title={`${embed.providerLabel} embed`}
							/>
						</div>
					)}
				</div>
			</div>
			<EmbedUrlModal ref={editModalRef} />
		</>
	);
}
