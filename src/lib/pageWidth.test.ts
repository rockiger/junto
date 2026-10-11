import { describe, expect, it } from "bun:test";
import {
	PAGE_WIDTH_FULL,
	PAGE_WIDTH_READABLE,
	PAGE_WIDTH_WIDE,
	parsePageContent,
	serializePageContent,
} from "./pageWidth";

describe("pageWidth", () => {
	it("parses content without frontmatter as readable width", () => {
		expect(parsePageContent("# Hello\n\nWorld")).toEqual({
			pageWidth: PAGE_WIDTH_READABLE,
			body: "# Hello\n\nWorld",
		});
	});

	it("parses full width from frontmatter", () => {
		const content = "---\npageWidth: full\n---\n# Hello";
		expect(parsePageContent(content)).toEqual({
			pageWidth: PAGE_WIDTH_FULL,
			body: "# Hello",
		});
	});

	it("parses wide width from frontmatter", () => {
		const content = "---\npageWidth: wide\n---\n# Hello";
		expect(parsePageContent(content)).toEqual({
			pageWidth: PAGE_WIDTH_WIDE,
			body: "# Hello",
		});
	});

	it("treats legacy reduced width as readable", () => {
		const content = "---\npageWidth: reduced\n---\n# Hello";
		expect(parsePageContent(content)).toEqual({
			pageWidth: PAGE_WIDTH_READABLE,
			body: "# Hello",
		});
	});

	it("falls back to readable for an unknown width", () => {
		const content = "---\npageWidth: huge\n---\n# Hello";
		expect(parsePageContent(content)).toEqual({
			pageWidth: PAGE_WIDTH_READABLE,
			body: "# Hello",
		});
	});

	it("omits frontmatter for readable width on serialize", () => {
		expect(serializePageContent("# Hello", PAGE_WIDTH_READABLE)).toBe(
			"# Hello",
		);
	});

	it("adds frontmatter for wide width on serialize", () => {
		expect(serializePageContent("# Hello", PAGE_WIDTH_WIDE)).toBe(
			"---\npageWidth: wide\n---\n# Hello",
		);
	});

	it("adds frontmatter for full width on serialize", () => {
		expect(serializePageContent("# Hello", PAGE_WIDTH_FULL)).toBe(
			"---\npageWidth: full\n---\n# Hello",
		);
	});

	it("round-trips wide width", () => {
		const body = "# Title\n\nParagraph.";
		const serialized = serializePageContent(body, PAGE_WIDTH_WIDE);
		expect(parsePageContent(serialized)).toEqual({
			pageWidth: PAGE_WIDTH_WIDE,
			body,
		});
	});

	it("round-trips full width", () => {
		const body = "# Title\n\nParagraph.";
		const serialized = serializePageContent(body, PAGE_WIDTH_FULL);
		expect(parsePageContent(serialized)).toEqual({
			pageWidth: PAGE_WIDTH_FULL,
			body,
		});
	});
});
