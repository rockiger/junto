import { describe, expect, it } from "bun:test";
import {
	countWords,
	formatStatDate,
	formatStatDateTime,
	formatWordCount,
} from "./page-stats-helper";

describe("countWords", () => {
	it("returns 0 for empty or whitespace-only text", () => {
		expect(countWords("")).toBe(0);
		expect(countWords("   \n\t  ")).toBe(0);
	});

	it("counts words across spaces, tabs, and newlines", () => {
		expect(countWords("Hello world")).toBe(2);
		expect(countWords("  One   two\nthree\tfour  ")).toBe(4);
	});

	it("counts Unicode words accurately", () => {
		expect(countWords("Überblick über Änderungen")).toBe(3);
	});
});

describe("formatStatDate", () => {
	it("formats valid ISO timestamps", () => {
		expect(formatStatDate("2026-12-02T14:30:00.000Z")).toMatch(
			/^[A-Z][a-z]{2} \d{1,2}, 2026$/,
		);
	});

	it("returns an em-dash for missing or invalid timestamps", () => {
		expect(formatStatDate(undefined)).toBe("—");
		expect(formatStatDate(null)).toBe("—");
		expect(formatStatDate("")).toBe("—");
		expect(formatStatDate("not-a-date")).toBe("—");
	});
});

describe("formatStatDateTime", () => {
	it("formats valid timestamps with hours and minutes", () => {
		expect(formatStatDateTime("2026-12-02T14:30:00.000Z")).toMatch(
			/^[A-Z][a-z]{2} \d{1,2}, 2026, \d{2}:\d{2}$/,
		);
	});

	it("returns undefined for missing or invalid timestamps", () => {
		expect(formatStatDateTime(undefined)).toBeUndefined();
		expect(formatStatDateTime("invalid")).toBeUndefined();
	});
});

describe("formatWordCount", () => {
	it("formats numbers with thousands separators and clamps negatives", () => {
		expect(formatWordCount(0)).toBe("0");
		expect(formatWordCount(42)).toBe("42");
		expect(formatWordCount(12345)).toBe("12,345");
		expect(formatWordCount(-5)).toBe("0");
	});
});
