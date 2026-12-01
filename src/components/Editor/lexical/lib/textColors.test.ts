import { describe, expect, test } from "bun:test";
import {
	HIGHLIGHT_COLORS,
	isSafeCssColor,
	mergeInlineTextStyle,
	parseInlineTextStyle,
	TEXT_COLORS,
} from "./textColors";

describe("textColors", () => {
	test("provides curated palettes with valid CSS hex colors", () => {
		expect(TEXT_COLORS.length).toBeGreaterThanOrEqual(8);
		expect(HIGHLIGHT_COLORS.length).toBeGreaterThanOrEqual(8);
		for (const item of [...TEXT_COLORS, ...HIGHLIGHT_COLORS]) {
			expect(isSafeCssColor(item.value)).toBe(true);
		}
	});

	test("rejects unsafe CSS values", () => {
		expect(isSafeCssColor("red; background: url(evil)")).toBe(false);
		expect(isSafeCssColor("url(https://evil.example/x)")).toBe(false);
		expect(isSafeCssColor("expression(alert(1))")).toBe(false);
		expect(isSafeCssColor("")).toBe(false);
	});

	test("parses and merges color and background-color independently", () => {
		const withHighlight = mergeInlineTextStyle("", {
			backgroundColor: "#FEF08A",
		});
		expect(withHighlight).toBe("background-color: #fef08a;");

		const withBoth = mergeInlineTextStyle(withHighlight, {
			color: "#DC2626",
		});
		expect(parseInlineTextStyle(withBoth)).toEqual({
			backgroundColor: "#fef08a",
			color: "#dc2626",
		});

		const onlyColor = mergeInlineTextStyle(withBoth, {
			backgroundColor: null,
		});
		expect(parseInlineTextStyle(onlyColor)).toEqual({
			backgroundColor: null,
			color: "#dc2626",
		});
	});
});
