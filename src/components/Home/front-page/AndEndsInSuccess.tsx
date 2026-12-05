import type { MdiReactIconComponentType } from "mdi-react";
import BookPlusMultipleIcon from "mdi-react/BookPlusMultipleIcon";
import ClipboardCheckIcon from "mdi-react/ClipboardCheckIcon";
import MessageQuestionIcon from "mdi-react/MessageQuestionIcon";
import type { ReactNode } from "react";
import connectMcp from "static/img/connect-mcp.webp";

/**
 * Single AI-integration capability item rendered below the Connect AI showcase.
 *
 * What: Pairs a compact tinted icon badge with a short heading and factual copy.
 * Why: Keeps the three MCP guarantees scannable without repeating oversized
 * icon-circle cards that compete with the product screenshot above.
 * How: Uses `public-theme.css` tokens (`bg-pub-accent`, `text-pub-primary`,
 * `text-pub-foreground`, `text-pub-muted`) in a left-aligned column layout.
 */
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
		<div className="flex flex-col items-start text-left">
			<div className="mb-3 flex size-10 items-center justify-center rounded-pub-md bg-pub-accent text-pub-primary">
				<Icon aria-hidden className="size-5" />
			</div>
			<h3 className="text-lg font-semibold leading-snug text-pub-foreground">
				{headline}
			</h3>
			<p className="mt-2 text-pub-muted">{children}</p>
		</div>
	);
}

/**
 * Public landing page section showcasing Fulcrum's remote MCP integration.
 *
 * What: Displays the live Connect AI dialog screenshot (`connect-mcp.webp`)
 * above three concrete client, permission, and version-history guarantees.
 * Why: Gives visitors immediate visual proof of how Claude, ChatGPT, and Cursor
 * connect to their Google Drive wiki via MCP.
 * How: Frames the screenshot in `.pub-glow-card` on `bg-pub-surface` and lays
 * out the three supporting points in a responsive 3-column grid underneath.
 */
export function AndEndsInSuccess() {
	return (
		<section className="bg-pub-surface">
			<div className="mx-auto max-w-7xl px-6 py-16 sm:px-[6%] sm:py-24">
				<div className="mx-auto mb-10 max-w-2xl text-center">
					<h2 className="frontpage-header mb-4 mt-0 text-[42px] font-medium leading-tight text-pub-foreground max-sm:text-3xl">
						Connect your AI tools directly to your wiki
					</h2>
					<p className="text-pub-muted">
						Fulcrum includes a remote MCP server at{" "}
						<code className="rounded-pub-sm bg-pub-background px-1.5 py-0.5 text-sm text-pub-foreground border border-pub-border">
							https://mcp.fulcrum.wiki/mcp
						</code>
						. Connect Claude, ChatGPT, Cursor, or any MCP-compatible assistant
						to search and edit your Markdown pages directly in Google Drive.
					</p>
				</div>
				<div className="pub-glow-card mx-auto mb-14 max-w-4xl">
					<img
						alt="Fulcrum Wiki Connect AI dialog showing the remote MCP server URL, privacy guarantees, and Claude, ChatGPT, and Cursor setup tabs"
						className="block h-auto w-full"
						decoding="async"
						loading="lazy"
						src={connectMcp}
					/>
				</div>
				<div className="mx-auto grid max-w-5xl grid-cols-1 gap-8 md:grid-cols-3 md:gap-10">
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
		</section>
	);
}
