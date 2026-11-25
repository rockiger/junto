/**
 * Fulcrum MCP-Server-Factory (`@modelcontextprotocol/sdk`).
 *
 * WAS: Erzeugt pro eingehendem Request eine isolierte `McpServer`-Instanz mit
 *      den passenden Fulcrum-Wiki-Tools für den jeweiligen Nutzer und Modus
 *      (`read` vs. `write`).
 * WARUM: Im stateless Streamable-HTTP-Betrieb teilt sich der Container mehrere
 *        Nutzer gleichzeitig; eine frische Server-Instanz pro Request garantiert
 *        strikte Mandantentrennung und stellt sicher, dass im `read`-Modus
 *        Schreib-Tools weder sichtbar noch aufrufbar sind.
 * WIE: Registriert die 4 Read-Tools immer und die 4 Write-Tools ausschließlich
 *      bei `mode === "write"`. Liefert außerdem `instructions` zu Fulcrums
 *      Custom-Markdown-Blöcken, damit LLMs bestehende Diagramme/Layouts erhalten.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { AccessMode } from "../crypto/tokens";
import type { FulcrumWikiService } from "../drive/wikiService";

export interface CreateFulcrumMcpServerOptions {
	wikiService: FulcrumWikiService;
	mode: AccessMode;
}

/**
 * Erzeugt die Server-Instruktionen für das verbundene LLM (Markdown-Konventionen
 * und Sicherheitsregeln für Bearbeitung).
 */
function buildInstructions(mode: AccessMode): string {
	const lines = [
		"You are connected to a user's Fulcrum Wiki stored in Google Drive (Markdown files).",
		"Start with `list_spaces` or `search_pages` to orient yourself, and `get_wiki_tree` to inspect hierarchy.",
		"Fulcrum Markdown may contain special blocks that you MUST preserve intact when editing unless asked to change them:",
		"- `::: layout` ... `:::` (multi-column layouts)",
		"- `::: excalidraw <filename>` ... `:::` (embedded Excalidraw drawings)",
		"- `::: children` ... `:::` (auto-rendered child page list)",
		"- `:::width` ... `:::endwidth` (wide block containers)",
		"- ```mermaid ... ``` fenced diagrams",
	];

	if (mode === "read") {
		lines.push(
			"Current connection permission: READ-ONLY. You can search and read wiki pages, but cannot create, update, move, or archive pages.",
		);
	} else {
		lines.push(
			"Current connection permission: READ & WRITE. Always call `read_page` before `update_page`, and pass `expectedModifiedTime` from `read_page` to avoid overwriting concurrent edits. Permanent deletion is not supported; use `archive_page` to archive obsolete pages.",
		);
	}

	return lines.join("\n");
}

/**
 * Formatiert eine erfolgreiche Tool-Antwort als lesbares JSON im MCP-Text-Content.
 */
function jsonResult(data: unknown) {
	return {
		content: [
			{
				type: "text" as const,
				text: JSON.stringify(data, null, 2),
			},
		],
	};
}

/**
 * Formatiert Fehler als MCP-Tool-Fehler (`isError: true`) statt die gesamte
 * JSON-RPC-Verbindung abzubrechen.
 */
function errorResult(error: unknown) {
	const message = error instanceof Error ? error.message : String(error);
	return {
		isError: true,
		content: [
			{
				type: "text" as const,
				text: message,
			},
		],
	};
}

/**
 * Erstellt eine konfigurierte `McpServer`-Instanz für einen Request.
 */
export function createFulcrumMcpServer({
	wikiService,
	mode,
}: CreateFulcrumMcpServerOptions): McpServer {
	const server = new McpServer(
		{
			name: "fulcrum-wiki",
			version: "0.1.0",
		},
		{
			instructions: buildInstructions(mode),
		},
	);

	// -------------------------------------------------------------------------
	// Read-Tools (immer verfügbar)
	// -------------------------------------------------------------------------

	server.registerTool(
		"list_spaces",
		{
			title: "List Wiki Spaces",
			description:
				"List all Fulcrum wiki spaces accessible to the user (personal 'My Wiki' plus shared spaces), including their rootPageId and rootFolderId.",
			inputSchema: {},
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async () => {
			try {
				const spaces = await wikiService.listSpaces();
				return jsonResult({ spaces });
			} catch (error) {
				return errorResult(error);
			}
		},
	);

	server.registerTool(
		"get_wiki_tree",
		{
			title: "Get Wiki Page Tree",
			description:
				"Return the hierarchical page tree for one space or all spaces, excluding archived and trashed pages.",
			inputSchema: {
				spaceId: z
					.string()
					.optional()
					.describe(
						"Optional space rootPageId, rootFolderId, or space name. Omit to list trees for all spaces.",
					),
				maxDepth: z
					.number()
					.int()
					.min(1)
					.max(20)
					.optional()
					.describe("Optional maximum nesting depth (default 20)."),
			},
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ spaceId, maxDepth }) => {
			try {
				const trees = await wikiService.getWikiTree({ spaceId, maxDepth });
				return jsonResult({ trees });
			} catch (error) {
				return errorResult(error);
			}
		},
	);

	server.registerTool(
		"search_pages",
		{
			title: "Search Wiki Pages",
			description:
				"Full-text and title search across the user's Fulcrum wiki pages using Google Drive's search index.",
			inputSchema: {
				query: z.string().min(1).describe("Search terms to find in titles or page content."),
				includeArchived: z
					.boolean()
					.optional()
					.describe("Include archived pages in results (default false)."),
				limit: z
					.number()
					.int()
					.min(1)
					.max(100)
					.optional()
					.describe("Maximum number of results to return (default 20)."),
			},
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ query, includeArchived, limit }) => {
			try {
				const results = await wikiService.searchPages({
					query,
					includeArchived,
					limit,
				});
				return jsonResult({ query, count: results.length, results });
			} catch (error) {
				return errorResult(error);
			}
		},
	);

	server.registerTool(
		"read_page",
		{
			title: "Read Wiki Page",
			description:
				"Read the full Markdown content, breadcrumbs, direct child pages, modifiedTime, and Fulcrum URL of a wiki page.",
			inputSchema: {
				pageId: z
					.string()
					.min(1)
					.describe("The Google Drive file ID of the page (from list_spaces, get_wiki_tree, or search_pages)."),
			},
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
				openWorldHint: false,
			},
		},
		async ({ pageId }) => {
			try {
				const page = await wikiService.readPage(pageId);
				return jsonResult(page);
			} catch (error) {
				return errorResult(error);
			}
		},
	);

	// -------------------------------------------------------------------------
	// Write-Tools (ausschließlich bei mode === "write")
	// -------------------------------------------------------------------------

	if (mode === "write") {
		server.registerTool(
			"create_page",
			{
				title: "Create Wiki Page",
				description:
					"Create a new Markdown page under a space root or another page. Automatically creates Fulcrum's child folder structure when needed.",
				inputSchema: {
					parentPageId: z
						.string()
						.min(1)
						.describe(
							"The rootPageId of a space (for a top-level page) or pageId of an existing parent page.",
						),
					title: z
						.string()
						.min(1)
						.describe("Human-readable page title (without .md extension)."),
					content: z
						.string()
						.describe("Markdown content of the new page."),
				},
				annotations: {
					readOnlyHint: false,
					destructiveHint: false,
					idempotentHint: false,
					openWorldHint: false,
				},
			},
			async ({ parentPageId, title, content }) => {
				try {
					const created = await wikiService.createPage({
						parentPageId,
						title,
						content,
					});
					return jsonResult(created);
				} catch (error) {
					return errorResult(error);
				}
			},
		);

		server.registerTool(
			"update_page",
			{
				title: "Update Wiki Page",
				description:
					"Update a wiki page's Markdown content and/or title. Preserves Fulcrum pageWidth frontmatter. Pass expectedModifiedTime from read_page to guard against concurrent edits.",
				inputSchema: {
					pageId: z.string().min(1).describe("The pageId to update."),
					content: z
						.string()
						.optional()
						.describe("New full Markdown content for the page."),
					title: z
						.string()
						.min(1)
						.optional()
						.describe("Optional new title (without .md extension)."),
					expectedModifiedTime: z
						.string()
						.optional()
						.describe(
							"Optional modifiedTime from read_page for optimistic locking; aborts if the page changed since reading.",
						),
				},
				annotations: {
					readOnlyHint: false,
					destructiveHint: false,
					idempotentHint: true,
					openWorldHint: false,
				},
			},
			async ({ pageId, content, title, expectedModifiedTime }) => {
				try {
					const updated = await wikiService.updatePage({
						pageId,
						content,
						title,
						expectedModifiedTime,
					});
					return jsonResult(updated);
				} catch (error) {
					return errorResult(error);
				}
			},
		);

		server.registerTool(
			"move_page",
			{
				title: "Move Wiki Page",
				description:
					"Move a wiki page (along with all of its nested child pages) under a different parent page or space root.",
				inputSchema: {
					pageId: z.string().min(1).describe("The pageId to move."),
					targetParentPageId: z
						.string()
						.min(1)
						.describe(
							"The destination space rootPageId or target parent pageId.",
						),
				},
				annotations: {
					readOnlyHint: false,
					destructiveHint: false,
					idempotentHint: true,
					openWorldHint: false,
				},
			},
			async ({ pageId, targetParentPageId }) => {
				try {
					const moved = await wikiService.movePage({
						pageId,
						targetParentPageId,
					});
					return jsonResult(moved);
				} catch (error) {
					return errorResult(error);
				}
			},
		);

		server.registerTool(
			"archive_page",
			{
				title: "Archive or Restore Wiki Page",
				description:
					"Archive a wiki page (soft-archive via Fulcrum's isArchived property) or restore an archived page. Never permanently deletes files.",
				inputSchema: {
					pageId: z.string().min(1).describe("The pageId to archive or restore."),
					archived: z
						.boolean()
						.optional()
						.describe("true to archive (default), false to restore."),
				},
				annotations: {
					readOnlyHint: false,
					destructiveHint: false,
					idempotentHint: true,
					openWorldHint: false,
				},
			},
			async ({ pageId, archived }) => {
				try {
					const result = await wikiService.archivePage({ pageId, archived });
					return jsonResult(result);
				} catch (error) {
					return errorResult(error);
				}
			},
		);
	}

	return server;
}
