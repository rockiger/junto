import { describe, expect, it } from "bun:test";
import { filterLinkItems } from "./filterLinkItems";

const items = [
	{ href: "/page/notes", name: "Meeting notes" },
	{ href: "/page/plan", name: "Roadmap" },
	{ href: "/page/budget", name: "Budget 2026" },
];

describe("filterLinkItems", () => {
	it("returns every item when the query is empty", () => {
		expect(filterLinkItems(items, "  ")).toEqual(items);
	});

	it("matches the page name and the href", () => {
		expect(filterLinkItems(items, "meet").map((item) => item.name)).toEqual([
			"Meeting notes",
		]);
		expect(filterLinkItems(items, "budget").map((item) => item.href)).toEqual([
			"/page/budget",
		]);
	});
});
