import { Button } from "components/gsuite-components";
import { FEEDBACK_FORM_URL } from "lib/constants";

import CreateNewWiki1 from "./CreateNewWiki1.png";
import CreateNewWiki2 from "./CreateNewWiki2.png";

export { FulcrumFaq };

function FulcrumFaq() {
	return (
		<>
			<h2>Where is my data stored, and can I take it with me?</h2>
			<p>
				Every page you create is stored as a plain <code>.md</code> Markdown
				file in your own Google Drive. Fulcrum does not store your wiki content
				on its own servers, so you can open, back up, or edit your files with
				any Markdown tool at any time.
			</p>
			<h2>How do I connect AI assistants like Claude, ChatGPT, or Cursor?</h2>
			<p>
				Click <strong>Connect AI</strong> in the app header (or open the{" "}
				<strong>Connect AI</strong> tab in the Help dialog) to copy the remote
				MCP server URL (<code>https://mcp.fulcrum.wiki/mcp</code>) and follow
				the setup steps for Claude, ChatGPT, Cursor, or any other
				MCP-compatible client.
			</p>
			<p>
				Before signing in with Google, you choose either{" "}
				<strong>Read only</strong> or <strong>Read &amp; Write</strong> access.
				Permanent deletion is disabled for AI clients, Google Drive keeps full
				version history for every edit, and the MCP server stores neither your
				content nor your Google tokens.
			</p>
			<h2>What content blocks does the editor support?</h2>
			<p>
				Type <code>/</code> in the editor to open the slash command menu. You
				can insert headings, tables, interactive checklists, code blocks,
				collapsible sections, multi-column layouts, Mermaid diagrams,
				Excalidraw drawings, images, Google Drive file links, and embeds from
				YouTube, Figma, or Loom.
			</p>
			<h2>How can I delete single pages?</h2>
			<p>
				Right now, it is not possible to permanently delete pages from inside
				Fulcrum. You can archive them instead, which removes them from your wiki
				structure and moves them to your archive. To archive a page, click the
				archive icon in the upper right corner of a wiki page.
			</p>
			<p>
				To permanently delete a page from your Google Drive, go to your wiki
				folder in Google Drive, search for the title of the page, and delete it
				there.
			</p>
			<h2>How can I delete all sub-pages of a page?</h2>
			<p>
				Right now, it is not possible to permanently delete sub-pages from
				inside Fulcrum. You can archive them instead, which removes them from
				your wiki structure and moves them to your archive. To archive a page
				and its sub-pages, click the archive icon in the upper right corner of
				the wiki page.
			</p>

			<p>
				To remove them from your Google Drive, find the folder with the same
				name as your page ID in your Google Drive. You can find the page ID at
				the end of the page URL, e.g.{" "}
				<i className="break-all">https://www.fulcrum.wiki/page/[page-ID]</i>.
			</p>
			<h2>How can I move wikis in Google Drive?</h2>
			<p>
				To move a wiki in your Google Drive, move its folder. For{" "}
				<strong>My Wiki</strong>, the folder name is{" "}
				<strong>Fulcrum Documents</strong>. For all other wikis, the folder has
				the same name as the wiki.
			</p>
			<h2>How can I move pages?</h2>
			<p>
				You can move pages directly inside Fulcrum. Open the page menu and
				select <strong>Move</strong> to pick a new parent page or wiki, or drag
				and drop the page to its new position in the sidebar.
			</p>
			<h2>How can I rename wikis or the root page of a wiki?</h2>
			<p>
				Open the wiki&apos;s root page, open the page menu (three dots in the
				top right), and select <strong>Rename wiki</strong>. This updates both
				the wiki name in Fulcrum and its folder name in Google Drive.{" "}
				<strong>My Wiki</strong> cannot be renamed right now.
			</p>
			<h2>How do I create a new (shared) wiki?</h2>
			<p>
				On the Fulcrum dashboard, click the <strong>+ New</strong> button or
				press <code>c</code> to create a new wiki directly inside Fulcrum.
			</p>
			<p>
				You can also create a wiki from Google Drive, including inside a Shared
				Drive. Open the folder where you want the wiki to live, click{" "}
				<strong>New</strong>, then choose <strong>More</strong> and{" "}
				<strong>Fulcrum Wiki</strong>. Enter a name in the dialog to finish.
			</p>
			<p>
				<img
					alt="Create New Wiki 1/2"
					className="shadow"
					src={CreateNewWiki1}
				/>
			</p>

			<p>
				<img
					alt="Create New Wiki 2/2"
					className="shadow"
					src={CreateNewWiki2}
				/>
			</p>
			<p>
				You can create as many wikis as you need in different folders, as long
				as you do not create a new wiki inside a folder that is already used as
				a wiki.
			</p>
			<h2>How do I share a wiki?</h2>
			<p>
				Shared Drives require a Google Workspace account. To create a shared
				wiki, add it inside a Shared Drive from Google Drive. Every member of
				that Shared Drive will have access to the wiki.
			</p>
			<h2>
				I cannot share pages. The share dialog always shows an error or is
				blank.
			</h2>
			<p>
				For the Google share dialog to function properly, you need to deactivate
				your ad blocker.
			</p>
			<p>The share dialog does not work on Shared Drives.</p>
			<h2>I have another question. Where can I get help?</h2>
			<p>
				You can get answers to your question here.{" "}
				<Button
					onPress={() =>
						window.open(FEEDBACK_FORM_URL, "_blank", "noopener,noreferrer")
					}
					variant="primary"
					style={{ display: "inline" }}
				>
					Ask Question
				</Button>
			</p>
			<p>
				<i>Last modified on December 4, 2026</i>
			</p>
		</>
	);
}
