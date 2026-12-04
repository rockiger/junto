import type { MdiReactIconComponentType } from "mdi-react";
import BookPlusMultipleIcon from "mdi-react/BookPlusMultipleIcon";
import ClipboardCheckIcon from "mdi-react/ClipboardCheckIcon";
import MessageQuestionIcon from "mdi-react/MessageQuestionIcon";
import type { ReactNode } from "react";

function Reason({
	children,
	headline,
	icon: Icon,
}: {
	children: ReactNode;
	headline: string;
	icon: MdiReactIconComponentType;
}) {
	return (
		<div className="col mx-auto flex max-w-md flex-col items-center px-6 py-6">
			<div className="mt-12 flex h-24 w-24 items-center justify-center rounded-full border-4 border-icon-blue">
				<Icon aria-hidden className="h-12 w-12 text-icon-blue" />
			</div>
			<h3 className="mt-8 text-center text-2xl">{headline}</h3>
			<p className="mt-2 text-center">{children}</p>
		</div>
	);
}

export function AndEndsInSuccess() {
	return (
		<div className="bg-pub-surface max-lg:px-4">
			<div className="mx-auto max-w-7xl py-12 px-8 sm:py-20 sm:px-[6%]">
				<div className="flex flex-col items-center">
					<h2 className="frontpage-header mx-auto mb-8 mt-0 max-w-180 text-center text-[42px] leading-tight font-medium max-sm:text-3xl">
						Connect your AI tools directly to your wiki
					</h2>
					<p className="mx-auto mb-8 max-w-3xl text-center">
						Fulcrum includes a remote MCP server at{" "}
						<code className="rounded bg-black/5 px-1.5 py-0.5 text-sm">
							https://mcp.fulcrum.wiki/mcp
						</code>
						. Connect Claude, ChatGPT, Cursor, or any MCP-compatible assistant
						to search and edit your Markdown pages directly in Google Drive.
					</p>
				</div>
				<div className="mx-auto flex max-w-7xl flex-col lg:-mt-6 lg:flex-row">
					<Reason headline="Works with your AI clients" icon={BookPlusMultipleIcon}>
						Paste the MCP server URL into your AI client and sign in with
						Google. Your assistant can search your wiki and write updates
						directly to your Markdown files.
					</Reason>
					<Reason
						headline="You choose the access level"
						icon={MessageQuestionIcon}
					>
						Pick Read only or Read &amp; Write access before signing in. Your
						pages stay in Google Drive, and the MCP server stores neither your
						content nor your Google tokens.
					</Reason>
					<Reason
						headline="Safe edits with version history"
						icon={ClipboardCheckIcon}
					>
						Permanent deletion is disabled for AI clients. Google Drive keeps
						full version history for every edit, so you can inspect changes or
						restore an earlier version at any time.
					</Reason>
				</div>
			</div>
		</div>
	);
}
