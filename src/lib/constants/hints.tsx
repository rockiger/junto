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
};
