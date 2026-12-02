/**
 * Default onboarding hint definitions shown to new Fulcrum users.
 *
 * Grouped by UI scope (`dashboard`, `wiki_page`) and ordered by `rank` so only
 * the highest-priority unread hint per scope is highlighted at any time.
 */

import type { HintMap } from "components/gsuite-components/hint";

export const hints: HintMap = {
	dashboard: {
		dashboard: {
			unread: true,
			message:
				"Your dashboard shows an overview of your wikis and your last opened or edited pages.",
			rank: 10,
			title: "Fulcrum Dashboard",
		},
		new_page: {
			unread: true,
			message:
				'Click on the "New" button or press (c) to create a new wiki or page.',
			rank: 20,
			title: "Create new wiki or page",
		},
	},
	wiki_page: {
		edit_page: {
			unread: true,
			message: "Click on the pencil button or press (e) to edit a page.",
			rank: 10,
			title: "Edit page",
		},
		star_page: {
			unread: true,
			message:
				'Click on the star button or press (f) to star a page. You will find all starred pages in your sidebar under "Starred".',
			rank: 20,
			title: "Star page",
		},
		page_menu: {
			unread: true,
			message:
				"Open the page menu to adjust page width, move or archive the page, view version history, or share it.",
			rank: 30,
			title: "Page menu",
		},
	},
	editor: {
		toolbar: {
			unread: true,
			message:
				"Use the toolbar to format text, add headings, lists, links, images, tables, or column layouts. Hover any button to see its keyboard shortcut.",
			rank: 10,
			title: "Editor toolbar",
		},
		slash_command: {
			unread: true,
			message:
				'Click the "+" button next to any block or type "/" anywhere in the editor to quickly insert headings, lists, tables, drawings, toggles, and embeds. Hold Ctrl/Alt while clicking "+" to insert above.',
			rank: 20,
			title: "Insert blocks with + or /",
		},
		text_colors: {
			unread: true,
			message:
				"Use text colors and the highlighter marker to emphasize important words and passages.",
			rank: 30,
			title: "Text color & highlight",
		},
		collapsible_section: {
			unread: true,
			message:
				"Insert expandable sections (or type /toggle). They start closed by default — readers can also toggle and save their open state in read-only mode.",
			rank: 40,
			title: "Collapsible sections",
		},
		web_embeds: {
			unread: true,
			message:
				"Embed YouTube, X, Instagram, Figma, Loom, Vimeo, or CodePen via this button, /embed, or by clicking a pasted link and converting it.",
			rank: 50,
			title: "Embed web content",
		},
	},
};
