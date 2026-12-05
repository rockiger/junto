import { describe, expect, test } from "bun:test";
import { hints as defaultHints } from "lib/constants/hints";
import { isLocalhostHostname } from "lib/hints/resetHints";
import { mergePersistedHints } from "store/app-store";
import {
	hintMap2HintMapAppConfig,
	makeHintConfigRead,
	makeHintRead,
	mergeHintData,
	parseHintAppConfig,
	showHint,
} from "./hint-helpers";

const createHintData = () => ({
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
				'Click on the star button or press (f) to star a page. You will find all starred pages in your sidebar under "Starred"',
			rank: 20,
			title: "Star page",
		},
		page_menu: {
			unread: true,
			message: "Open the page menu for archive, history, sharing, and width.",
			rank: 30,
			title: "Page Menu",
		},
	},
});

const hintAppConfig = {
	wiki_page: {
		edit_page: {
			unread: false,
		},
		star_page: {
			unread: false,
		},
	},
};

const mergedHintData = {
	wiki_page: {
		edit_page: {
			unread: false,
			message: "Click on the pencil button or press (e) to edit a page.",
			rank: 10,
			title: "Edit page",
		},
		star_page: {
			unread: false,
			message:
				'Click on the star button or press (f) to star a page. You will find all starred pages in your sidebar under "Starred"',
			rank: 20,
			title: "Star page",
		},
		page_menu: {
			unread: true,
			message: "Open the page menu for archive, history, sharing, and width.",
			rank: 30,
			title: "Page Menu",
		},
	},
};

const updatedAppConfig = {
	wiki_page: {
		edit_page: {
			unread: false,
		},
		star_page: {
			unread: false,
		},
		page_menu: {
			unread: false,
		},
	},
};

const updatedHintData = {
	wiki_page: {
		edit_page: {
			unread: false,
			message: "Click on the pencil button or press (e) to edit a page.",
			rank: 10,
			title: "Edit page",
		},
		star_page: {
			unread: false,
			message:
				'Click on the star button or press (f) to star a page. You will find all starred pages in your sidebar under "Starred"',
			rank: 20,
			title: "Star page",
		},
		page_menu: {
			unread: false,
			message: "Open the page menu for archive, history, sharing, and width.",
			rank: 30,
			title: "Page Menu",
		},
	},
};

describe("mergeHintData", () => {
	test("{} {} => {}", () => {
		expect(mergeHintData({}, {})).toEqual({});
	});

	test("hintData {} => cloned hintData", () => {
		const hintData = createHintData();
		const merged = mergeHintData(hintData, {});
		expect(merged).toEqual(hintData);
		expect(merged).not.toBe(hintData);
	});

	test("merges persisted read states without mutating default hintData", () => {
		const hintData = createHintData();
		const merged = mergeHintData(hintData, hintAppConfig);
		expect(merged).toEqual(mergedHintData);
		expect(hintData.wiki_page.edit_page.unread).toBe(true);
		expect(hintData.wiki_page.star_page.unread).toBe(true);
	});
});

describe("showHint", () => {
	test("returns false for unknown ID or missing scope", () => {
		expect(showHint("", mergedHintData.wiki_page, 0)).toBe(false);
		expect(showHint("edit_page", undefined, 0)).toBe(false);
	});

	test("shows only the lowest-rank unread hint in scope", () => {
		const freshHints = createHintData();
		expect(showHint("edit_page", freshHints.wiki_page, 0)).toBe(true);
		expect(showHint("star_page", freshHints.wiki_page, 0)).toBe(false);

		expect(showHint("edit_page", mergedHintData.wiki_page, 0)).toBe(false);
		expect(showHint("page_menu", mergedHintData.wiki_page, 0)).toBe(true);
	});

	test("stops showing hints once the per-session limit of 3 is reached", () => {
		expect(showHint("page_menu", mergedHintData.wiki_page, 2)).toBe(true);
		expect(showHint("page_menu", mergedHintData.wiki_page, 3)).toBe(false);
	});
});

describe("makeHintRead", () => {
	test("marks hint as read immutably", () => {
		const result = makeHintRead(mergedHintData, "page_menu", "wiki_page");
		expect(result).toEqual(updatedHintData);
		expect(result).not.toBe(mergedHintData);
		expect(mergedHintData.wiki_page.page_menu.unread).toBe(true);
	});

	test("returns original hints unchanged when id does not exist", () => {
		expect(makeHintRead(mergedHintData, "xyz", "wiki_page")).toBe(
			mergedHintData,
		);
	});
});

describe("makeHintConfigRead", () => {
	test("marks hint as read in app config immutably", () => {
		const result = makeHintConfigRead(
			hintAppConfig,
			mergedHintData,
			"page_menu",
			"wiki_page",
		);
		expect(result).toEqual(updatedAppConfig);
		expect(result).not.toBe(hintAppConfig);
		expect(hintAppConfig.wiki_page).not.toHaveProperty("page_menu");
	});

	test("returns original config unchanged when id does not exist", () => {
		expect(
			makeHintConfigRead(hintAppConfig, mergedHintData, "xyz", "wiki_page"),
		).toBe(hintAppConfig);
	});
});

describe("parseHintAppConfig", () => {
	test("parses valid hint config JSON", () => {
		expect(parseHintAppConfig(JSON.stringify(hintAppConfig))).toEqual(
			hintAppConfig,
		);
	});

	test("falls back to empty object for empty, malformed, or non-object JSON", () => {
		expect(parseHintAppConfig("")).toEqual({});
		expect(parseHintAppConfig("false")).toEqual({});
		expect(parseHintAppConfig("null")).toEqual({});
		expect(parseHintAppConfig("[]")).toEqual({});
		expect(parseHintAppConfig("{broken")).toEqual({});
	});
});

describe("hintMap2HintMapAppConfig", () => {
	const hintMap = {
		dashboard: {
			dashboard: {
				unread: false,
				message:
					"Your dashboard shows an overview of your wikis and your last opened or edited pages.",
				rank: 10,
				title: "Fulcrum Dashboard",
			},
			new_page: {
				unread: true,
				message:
					'Click on the "New Page" button or press (c) to create a new sub page of the current page.',
				rank: 20,
				title: "Create new page",
			},
		},
		wiki_page: {
			edit_page: {
				unread: false,
				message: "Click on the pencil button or press (e) to edit a page.",
				rank: 10,
				title: "Edit page",
			},
			star_page: {
				unread: false,
				message:
					'Click on the star button or press (f) to star a page. You will find all starred pages in your sidebar under "Starred"',
				rank: 20,
				title: "Star page",
			},
		},
	};

	const expectedConfig = {
		dashboard: {
			dashboard: {
				unread: false,
			},
		},
		wiki_page: {
			edit_page: {
				unread: false,
			},
			star_page: {
				unread: false,
			},
		},
	};

	test("extracts only read hints into compact app config", () => {
		expect(hintMap2HintMapAppConfig(hintMap)).toEqual(expectedConfig);
	});
});

describe("default dashboard hints order", () => {
	test("shows dashboard, then new_page, then connect_ai within the session limit", () => {
		let state = mergeHintData(defaultHints, {});
		expect(showHint("dashboard", state.dashboard, 0)).toBe(true);
		expect(showHint("new_page", state.dashboard, 0)).toBe(false);
		expect(showHint("connect_ai", state.dashboard, 0)).toBe(false);

		state = makeHintRead(state, "dashboard", "dashboard");
		expect(showHint("dashboard", state.dashboard, 1)).toBe(false);
		expect(showHint("new_page", state.dashboard, 1)).toBe(true);
		expect(showHint("connect_ai", state.dashboard, 1)).toBe(false);

		state = makeHintRead(state, "new_page", "dashboard");
		expect(showHint("new_page", state.dashboard, 2)).toBe(false);
		expect(showHint("connect_ai", state.dashboard, 2)).toBe(true);
	});

	test("returning users who dismissed earlier dashboard hints see connect_ai next", () => {
		const returningUserConfig = {
			dashboard: {
				dashboard: { unread: false },
				new_page: { unread: false },
			},
		};
		const merged = mergeHintData(defaultHints, returningUserConfig);
		expect(showHint("dashboard", merged.dashboard, 0)).toBe(false);
		expect(showHint("new_page", merged.dashboard, 0)).toBe(false);
		expect(showHint("connect_ai", merged.dashboard, 0)).toBe(true);
	});
});

describe("default editor hints order", () => {
	test("shows toolbar first, then slash_command, before specialized editor hints", () => {
		let state = mergeHintData(defaultHints, {});
		expect(showHint("toolbar", state.editor, 0)).toBe(true);
		expect(showHint("slash_command", state.editor, 0)).toBe(false);
		expect(showHint("text_colors", state.editor, 0)).toBe(false);

		state = makeHintRead(state, "toolbar", "editor");
		expect(showHint("toolbar", state.editor, 1)).toBe(false);
		expect(showHint("slash_command", state.editor, 1)).toBe(true);
		expect(showHint("text_colors", state.editor, 1)).toBe(false);

		state = makeHintRead(state, "slash_command", "editor");
		expect(showHint("slash_command", state.editor, 2)).toBe(false);
		expect(showHint("text_colors", state.editor, 2)).toBe(true);
	});

	test("rehydrating stale persisted hints restores latest ranks while keeping read states", () => {
		const stalePersistedHints = {
			editor: {
				text_colors: {
					unread: true,
					message: "Old text",
					rank: 10,
					title: "Text color & highlight",
				},
				collapsible_section: {
					unread: false,
					message: "Old text",
					rank: 20,
					title: "Collapsible sections",
				},
			},
		};

		const rehydrated = mergePersistedHints(stalePersistedHints, {});
		expect(showHint("toolbar", rehydrated.editor, 0)).toBe(true);
		expect(showHint("text_colors", rehydrated.editor, 0)).toBe(false);
		expect(rehydrated.editor.collapsible_section.unread).toBe(false);
		expect(rehydrated.editor.text_colors.rank).toBe(30);
	});
});

describe("isLocalhostHostname", () => {
	test("accepts localhost addresses and rejects production domains", () => {
		expect(isLocalhostHostname("localhost")).toBe(true);
		expect(isLocalhostHostname("LOCALHOST")).toBe(true);
		expect(isLocalhostHostname("127.0.0.1")).toBe(true);
		expect(isLocalhostHostname("[::1]")).toBe(true);
		expect(isLocalhostHostname("::1")).toBe(true);

		expect(isLocalhostHostname("fulcrum.wiki")).toBe(false);
		expect(isLocalhostHostname("pro.fulcrum.wiki")).toBe(false);
		expect(isLocalhostHostname("localhost.evil.com")).toBe(false);
	});
});
