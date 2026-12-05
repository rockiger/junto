/**
 * Wiederverwendbarer Inhalt zur Verbindung externer KI-Clients mit dem Fulcrum MCP-Server.
 *
 * WAS: Zeigt die kopierbare Remote-MCP-URL, einen kompakten Datenschutz-/
 *      Sicherheitshinweis sowie Client-spezifische Einrichtungsanleitungen für
 *      Claude, ChatGPT und Cursor/IDEs.
 * WARUM: Derselbe Inhalt wird sowohl im Desktop-Dialog (`ConnectAIDialog`) als
 *        auch im eigenen Reiter im Hilfe-Dialog (`HelpDialogContent`) genutzt,
 *        damit die Infos auf Mobilgeräten (ab 375px) ebenfalls voll nutzbar sind.
 * WIE: Nutzt React-Aria-`Tabs` und `Button`, kopiert URL und JSON-Konfiguration
 *      per Clipboard-API und stapelt URL-/Code-Blöcke auf schmalen Viewports.
 */

import { Event } from "components/Tracking";
import { MCP_SERVER_URL } from "lib/constants";
import CheckIcon from "mdi-react/CheckIcon";
import ContentCopyIcon from "mdi-react/ContentCopyIcon";
import { useEffect, useRef, useState } from "react";
import {
	Button,
	SelectionIndicator,
	Tab,
	TabList,
	TabPanel,
	TabPanels,
	Tabs,
} from "react-aria-components";

const clientTabClassName =
	"relative inline-flex min-h-11 shrink-0 cursor-pointer items-center whitespace-nowrap px-3 py-2 text-sm text-fg-muted outline-none transition-colors hover:text-fg-default data-focus-visible:ring-2 data-focus-visible:ring-accent/35 data-selected:font-medium data-selected:text-tab-selected";

/**
 * Kopier-Button mit kurzem "Copied"-Zustand für URL und Konfigurations-Snippets.
 *
 * WAS: Kopiert `value` in die Zwischenablage, zeigt für 2 Sekunden "Copied"
 *      und ruft optional `onCopied` nach erfolgreichem Kopieren auf.
 * WARUM: Gibt Nutzern direktes visuelles Feedback nach dem 1-Klick-Kopieren
 *        und erlaubt sauberes Activation-Tracking pro Ziel-Snippet.
 * WIE: Nutzt `navigator.clipboard.writeText` und räumt den Timer beim Unmount auf.
 */
function CopyButton({
	value,
	label = "Copy",
	className = "",
	onCopied,
}: {
	value: string;
	label?: string;
	className?: string;
	onCopied?: () => void;
}) {
	const [copied, setCopied] = useState(false);
	const timeoutRef = useRef<number | null>(null);

	useEffect(() => {
		return () => {
			if (timeoutRef.current !== null) {
				window.clearTimeout(timeoutRef.current);
			}
		};
	}, []);

	const handleCopy = async () => {
		try {
			await navigator.clipboard.writeText(value);
			setCopied(true);
			onCopied?.();
			if (timeoutRef.current !== null) {
				window.clearTimeout(timeoutRef.current);
			}
			timeoutRef.current = window.setTimeout(() => setCopied(false), 2000);
		} catch (error) {
			console.error("Failed to copy MCP configuration to clipboard", error);
		}
	};

	return (
		<Button
			type="button"
			onPress={handleCopy}
			className={`inline-flex min-h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-icon-blue px-3 py-1.5 text-xs font-semibold text-on-accent outline-none transition-opacity hover:opacity-90 data-focus-visible:shadow-focus ${className}`}
		>
			{copied ? (
				<>
					<CheckIcon className="h-4 w-4" />
					<span>Copied</span>
				</>
			) : (
				<>
					<ContentCopyIcon className="h-4 w-4" />
					<span>{label}</span>
				</>
			)}
		</Button>
	);
}

/**
 * Kerninhalt für "Connect AI" ohne umgebenden Modal-Rahmen.
 *
 * WAS: Rendert Einleitung, MCP-Server-URL, Privacy-&-Safety-Box und Client-Tabs.
 * WARUM: Ermöglicht die einheitliche Darstellung in `ConnectAIDialog` und im Hilfe-Reiter.
 * WIE: Responsives Flex-Layout ohne Überlauf ab 375px Viewport-Breite.
 */
export function ConnectAIContent() {
	const ideSnippet = JSON.stringify(
		{
			mcpServers: {
				"fulcrum-wiki": {
					url: MCP_SERVER_URL,
				},
			},
		},
		null,
		2,
	);

	return (
		<div className="flex flex-col gap-5 text-sm text-fg-default">
			<p className="m-0 leading-relaxed text-fg-muted">
				Connect Claude, ChatGPT, Cursor, or any MCP-compatible AI assistant to
				search, read, and maintain your Fulcrum Wiki directly in Google Drive.
			</p>

			{/* MCP Server URL mit 1-Klick-Copy */}
			<div className="flex flex-col gap-1.5">
				<span className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
					MCP Server URL
				</span>
				<div className="flex flex-col items-stretch gap-2 rounded-md border border-edge-strong bg-surface-paper p-2.5 sm:flex-row sm:items-center sm:px-3 sm:py-2">
					<code className="min-w-0 flex-1 overflow-x-auto py-0.5 text-xs text-fg-default select-all">
						{MCP_SERVER_URL}
					</code>
					<CopyButton
						value={MCP_SERVER_URL}
						label="Copy URL"
						className="w-full sm:w-auto"
						onCopied={() => Event("Activation", "MCP URL Copied")}
					/>
				</div>
			</div>

			{/* Sicherheits- und Datenschutz-Zusammenfassung */}
			<div className="rounded-md border border-border bg-surface-paper p-3 text-xs leading-relaxed text-fg-muted">
				<p className="mt-0 mb-1.5 font-semibold text-fg-default">
					Privacy &amp; Safety
				</p>
				<ul className="m-0 list-disc space-y-1 pl-4">
					<li>
						Choose <strong>Read only</strong> or{" "}
						<strong>Read &amp; Write</strong> before signing in with Google.
					</li>
					<li>
						Your pages stay in Google Drive — the MCP server stores neither your
						content nor your Google tokens.
					</li>
					<li>
						Permanent deletion is disabled, and Google Drive keeps full version
						history for every AI edit.
					</li>
				</ul>
			</div>

			{/* Client-spezifische Schritt-für-Schritt-Anleitungen */}
			<Tabs className="flex flex-col gap-3">
				<TabList
					aria-label="AI client setup instructions"
					className="flex gap-1 overflow-x-auto border-b border-border"
				>
					<Tab id="claude" className={clientTabClassName}>
						<span>Claude</span>
						<SelectionIndicator className="bg-tab-selected absolute right-0 bottom-0 left-0 h-[2px]" />
					</Tab>
					<Tab id="chatgpt" className={clientTabClassName}>
						<span>ChatGPT</span>
						<SelectionIndicator className="bg-tab-selected absolute right-0 bottom-0 left-0 h-[2px]" />
					</Tab>
					<Tab id="cursor" className={clientTabClassName}>
						<span>Cursor / IDE</span>
						<SelectionIndicator className="bg-tab-selected absolute right-0 bottom-0 left-0 h-[2px]" />
					</Tab>
				</TabList>

				<TabPanels className="text-sm text-fg-default">
					<TabPanel id="claude" className="outline-none">
						<ol className="m-0 list-decimal space-y-1.5 pl-5 leading-relaxed text-fg-muted">
							<li>
								Open <strong>Settings → Connectors</strong> in Claude.
							</li>
							<li>
								Click <strong>Add custom connector</strong> and paste the MCP
								Server URL above.
							</li>
							<li>
								Click <strong>Connect</strong>, choose <em>Read only</em> or{" "}
								<em>Read &amp; Write</em>, and sign in with your Google account.
							</li>
						</ol>
					</TabPanel>

					<TabPanel id="chatgpt" className="outline-none">
						<ol className="m-0 list-decimal space-y-1.5 pl-5 leading-relaxed text-fg-muted">
							<li>
								Open <strong>Settings → Apps &amp; Connectors</strong> in
								ChatGPT.
							</li>
							<li>
								Create a new MCP connector and paste the MCP Server URL above.
							</li>
							<li>
								Complete the Google sign-in prompt and pick <em>Read only</em>{" "}
								or <em>Read &amp; Write</em> access.
							</li>
						</ol>
					</TabPanel>

					<TabPanel id="cursor" className="flex flex-col gap-2.5 outline-none">
						<p className="m-0 leading-relaxed text-fg-muted">
							Add this entry to your MCP configuration (for example{" "}
							<code className="text-xs">.cursor/mcp.json</code>), then trigger
							sign-in when prompted:
						</p>
						<div className="overflow-hidden rounded-md border border-edge-strong bg-surface-paper">
							<div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
								<code className="text-xs text-fg-muted">.cursor/mcp.json</code>
								<CopyButton
									value={ideSnippet}
									label="Copy JSON"
									onCopied={() => Event("Activation", "Cursor Config Copied")}
								/>
							</div>
							<pre className="m-0 overflow-x-auto p-3 text-xs leading-relaxed text-fg-default">
								<code>{ideSnippet}</code>
							</pre>
						</div>
					</TabPanel>
				</TabPanels>
			</Tabs>
		</div>
	);
}

export default ConnectAIContent;
