/**
 * Dialog zur Verbindung externer KI-Clients mit dem Fulcrum MCP-Server.
 *
 * WAS: Zeigt die kopierbare Remote-MCP-URL, einen kompakten Datenschutz-/
 *      Sicherheitshinweis sowie Client-spezifische Einrichtungsanleitungen für
 *      Claude, ChatGPT und Cursor/IDEs.
 * WARUM: Fulcrum-Nutzer sollen ihre eigene KI ohne lokales CLI-Setup direkt aus
 *        der Web-App heraus mit ihrem Google-Drive-Wiki verbinden können.
 * WIE: Nutzt das bestehende React-Aria-`DialogModal` und `Tabs`, kopiert URL
 *      und JSON-Konfiguration über die Clipboard-API und gibt visuelles Feedback.
 */

import { DialogModal } from "components/gsuite-components/modal/dialog-modal";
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

export interface ConnectAIDialogProps {
	isOpen: boolean;
	onClose: () => void;
}

const tabClassName =
	"relative cursor-pointer px-3 py-2 text-sm text-fg-muted outline-none transition-colors hover:text-fg-default data-focus-visible:ring-2 data-focus-visible:ring-accent/35 data-selected:font-medium data-selected:text-tab-selected";

/**
 * Kopier-Button mit kurzem "Copied"-Zustand für URL und Konfigurations-Snippets.
 */
function CopyButton({
	value,
	label = "Copy",
}: {
	value: string;
	label?: string;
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
			className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-icon-blue px-3 py-1.5 text-xs font-semibold text-on-accent outline-none transition-opacity hover:opacity-90 data-focus-visible:shadow-focus"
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
 * Hauptinhalt des "Connect AI"-Dialogs auf Basis von `DialogModal`.
 */
export default function ConnectAIDialog({
	isOpen,
	onClose,
}: ConnectAIDialogProps) {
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
		<DialogModal
			isOpen={isOpen}
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			title="Connect AI"
			maxWidth="xl"
		>
			<div className="flex flex-col gap-5 text-sm text-fg-default">
				<p className="text-fg-muted">
					Connect Claude, ChatGPT, Cursor, or any MCP-compatible AI assistant to
					search, read, and maintain your Fulcrum Wiki directly in Google Drive.
				</p>

				{/* MCP Server URL mit 1-Klick-Copy */}
				<div className="flex flex-col gap-1.5">
					<span className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
						MCP Server URL
					</span>
					<div className="flex items-center gap-2 rounded-md border border-edge-strong bg-surface-paper px-3 py-2">
						<code className="min-w-0 flex-1 overflow-x-auto text-xs text-fg-default select-all">
							{MCP_SERVER_URL}
						</code>
						<CopyButton value={MCP_SERVER_URL} label="Copy URL" />
					</div>
				</div>

				{/* Sicherheits- und Datenschutz-Zusammenfassung */}
				<div className="rounded-md border border-border bg-surface-paper p-3 text-xs leading-relaxed text-fg-muted">
					<p className="mb-1 font-semibold text-fg-default">
						Privacy &amp; Safety
					</p>
					<ul className="list-disc space-y-1 pl-4">
						<li>
							Choose <strong>Read only</strong> or{" "}
							<strong>Read &amp; Write</strong> before signing in with Google.
						</li>
						<li>
							Your pages stay in Google Drive — the MCP server stores neither
							your content nor your Google tokens.
						</li>
						<li>
							Permanent deletion is disabled, and Google Drive keeps full
							version history for every AI edit.
						</li>
					</ul>
				</div>

				{/* Client-spezifische Schritt-für-Schritt-Anleitungen */}
				<Tabs className="flex flex-col gap-3">
					<TabList
						aria-label="AI client setup instructions"
						className="flex gap-1 border-b border-border"
					>
						<Tab id="claude" className={tabClassName}>
							<span>Claude</span>
							<SelectionIndicator className="bg-tab-selected absolute right-0 bottom-0 left-0 h-[2px]" />
						</Tab>
						<Tab id="chatgpt" className={tabClassName}>
							<span>ChatGPT</span>
							<SelectionIndicator className="bg-tab-selected absolute right-0 bottom-0 left-0 h-[2px]" />
						</Tab>
						<Tab id="cursor" className={tabClassName}>
							<span>Cursor / IDE</span>
							<SelectionIndicator className="bg-tab-selected absolute right-0 bottom-0 left-0 h-[2px]" />
						</Tab>
					</TabList>

					<TabPanels className="text-sm text-fg-default">
						<TabPanel id="claude" className="outline-none">
							<ol className="list-decimal space-y-1.5 pl-5 text-fg-muted">
								<li>
									Open <strong>Settings → Connectors</strong> in Claude.
								</li>
								<li>
									Click <strong>Add custom connector</strong> and paste the MCP
									Server URL above.
								</li>
								<li>
									Click <strong>Connect</strong>, choose{" "}
									<em>Read only</em> or <em>Read &amp; Write</em>, and sign in
									with your Google account.
								</li>
							</ol>
						</TabPanel>

						<TabPanel id="chatgpt" className="outline-none">
							<ol className="list-decimal space-y-1.5 pl-5 text-fg-muted">
								<li>
									Open <strong>Settings → Apps &amp; Connectors</strong> in
									ChatGPT.
								</li>
								<li>
									Create a new MCP connector and paste the MCP Server URL above.
								</li>
								<li>
									Complete the Google sign-in prompt and pick{" "}
									<em>Read only</em> or <em>Read &amp; Write</em> access.
								</li>
							</ol>
						</TabPanel>

						<TabPanel id="cursor" className="flex flex-col gap-2 outline-none">
							<p className="text-fg-muted">
								Add this entry to your MCP configuration (for example{" "}
								<code className="text-xs">.cursor/mcp.json</code>), then trigger
								sign-in when prompted:
							</p>
							<div className="relative rounded-md border border-edge-strong bg-surface-paper p-3">
								<div className="absolute top-2 right-2">
									<CopyButton value={ideSnippet} label="Copy JSON" />
								</div>
								<pre className="overflow-x-auto pr-24 text-xs leading-relaxed text-fg-default">
									<code>{ideSnippet}</code>
								</pre>
							</div>
						</TabPanel>
					</TabPanels>
				</Tabs>
			</div>
		</DialogModal>
	);
}
