import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
	completeFeedbackPrompt,
	dismissFeedbackPrompt,
	FEEDBACK_PROMPT_STORAGE_KEY,
	forceShowFeedbackPrompt,
	MAX_TRACKED_ACTIVE_DAYS,
	readFeedbackPromptState,
	recordActiveDay,
	recordFeedbackEngagement,
	resetFeedbackPrompt,
	shouldShowFeedbackPrompt,
	SNOOZE_DURATION_MS,
	snoozeFeedbackPrompt,
} from "./feedbackPrompt";

describe("feedbackPrompt", () => {
	const originalStorageDescriptor = Object.getOwnPropertyDescriptor(
		globalThis,
		"localStorage",
	);

	beforeEach(() => {
		localStorage.clear();
	});

	afterEach(() => {
		if (originalStorageDescriptor) {
			Object.defineProperty(
				globalThis,
				"localStorage",
				originalStorageDescriptor,
			);
		}
		localStorage.clear();
	});

	test("stays hidden for brand-new users below activity thresholds", () => {
		expect(shouldShowFeedbackPrompt()).toBe(false);

		recordActiveDay(new Date(2026, 11, 1, 10, 0, 0));
		recordActiveDay(new Date(2026, 11, 2, 10, 0, 0));
		recordFeedbackEngagement();
		recordFeedbackEngagement();

		expect(shouldShowFeedbackPrompt()).toBe(false);
	});

	test("shows after 3 unique active days and deduplicates same-day visits", () => {
		recordActiveDay(new Date(2026, 11, 1, 9, 0, 0));
		recordActiveDay(new Date(2026, 11, 1, 18, 30, 0));
		recordActiveDay(new Date(2026, 11, 2, 11, 0, 0));

		expect(readFeedbackPromptState().activeDays).toEqual([
			"2026-12-01",
			"2026-12-02",
		]);
		expect(shouldShowFeedbackPrompt()).toBe(false);

		recordActiveDay(new Date(2026, 11, 3, 8, 15, 0));
		expect(readFeedbackPromptState().activeDays).toEqual([
			"2026-12-01",
			"2026-12-02",
			"2026-12-03",
		]);
		expect(shouldShowFeedbackPrompt()).toBe(true);
	});

	test("caps stored activeDays to the most recent 10 unique dates", () => {
		for (let day = 1; day <= 12; day += 1) {
			recordActiveDay(new Date(2026, 10, day, 12, 0, 0));
		}

		const { activeDays } = readFeedbackPromptState();
		expect(activeDays).toHaveLength(MAX_TRACKED_ACTIVE_DAYS);
		expect(activeDays[0]).toBe("2026-11-03");
		expect(activeDays[activeDays.length - 1]).toBe("2026-11-12");
	});

	test("shows after 3 meaningful engagements even on day 1", () => {
		recordActiveDay(new Date(2026, 11, 5, 10, 0, 0));
		recordFeedbackEngagement();
		recordFeedbackEngagement();
		expect(shouldShowFeedbackPrompt()).toBe(false);

		recordFeedbackEngagement();
		expect(readFeedbackPromptState().engagementCount).toBe(3);
		expect(shouldShowFeedbackPrompt()).toBe(true);
	});

	test("hides for 14 days when snoozed and re-shows once snooze expires", () => {
		const start = Date.UTC(2026, 11, 5, 12, 0, 0);
		recordFeedbackEngagement();
		recordFeedbackEngagement();
		recordFeedbackEngagement();

		snoozeFeedbackPrompt(start);

		expect(shouldShowFeedbackPrompt(start)).toBe(false);
		expect(shouldShowFeedbackPrompt(start + SNOOZE_DURATION_MS - 1)).toBe(
			false,
		);
		expect(shouldShowFeedbackPrompt(start + SNOOZE_DURATION_MS)).toBe(true);
	});

	test("permanently hides when dismissed", () => {
		const now = Date.UTC(2026, 11, 5, 12, 0, 0);
		recordFeedbackEngagement();
		recordFeedbackEngagement();
		recordFeedbackEngagement();

		dismissFeedbackPrompt();

		expect(readFeedbackPromptState().status).toBe("dismissed");
		expect(shouldShowFeedbackPrompt(now)).toBe(false);
		expect(shouldShowFeedbackPrompt(now + SNOOZE_DURATION_MS * 10)).toBe(false);
	});

	test("permanently hides when completed", () => {
		const now = Date.UTC(2026, 11, 5, 12, 0, 0);
		recordFeedbackEngagement();
		recordFeedbackEngagement();
		recordFeedbackEngagement();

		completeFeedbackPrompt();

		expect(readFeedbackPromptState().status).toBe("completed");
		expect(shouldShowFeedbackPrompt(now)).toBe(false);
		expect(shouldShowFeedbackPrompt(now + SNOOZE_DURATION_MS * 10)).toBe(false);
	});

	test("supports forceShowFeedbackPrompt and resetFeedbackPrompt for local testing", () => {
		dismissFeedbackPrompt();
		expect(shouldShowFeedbackPrompt()).toBe(false);

		forceShowFeedbackPrompt();
		expect(shouldShowFeedbackPrompt()).toBe(true);

		resetFeedbackPrompt();
		expect(localStorage.getItem(FEEDBACK_PROMPT_STORAGE_KEY)).toBeNull();
		expect(shouldShowFeedbackPrompt()).toBe(false);
	});

	test("falls back safely when localStorage contains corrupt or non-object JSON", () => {
		localStorage.setItem(FEEDBACK_PROMPT_STORAGE_KEY, "{broken-json");
		expect(readFeedbackPromptState()).toEqual({
			activeDays: [],
			engagementCount: 0,
			status: "idle",
		});
		expect(shouldShowFeedbackPrompt()).toBe(false);

		localStorage.setItem(FEEDBACK_PROMPT_STORAGE_KEY, "[]");
		expect(readFeedbackPromptState()).toEqual({
			activeDays: [],
			engagementCount: 0,
			status: "idle",
		});

		localStorage.setItem(
			FEEDBACK_PROMPT_STORAGE_KEY,
			JSON.stringify({
				activeDays: ["2026-12-01", "invalid", "2026-12-01", 42],
				engagementCount: -5,
				status: "unknown",
				snoozedUntil: "soon",
			}),
		);
		expect(readFeedbackPromptState()).toEqual({
			activeDays: ["2026-12-01"],
			engagementCount: 0,
			status: "idle",
		});
	});

	test("handles throwing localStorage gracefully without crashing", () => {
		const throwingStorage = {
			getItem() {
				throw new Error("Storage blocked");
			},
			setItem() {
				throw new Error("Storage blocked");
			},
			removeItem() {
				throw new Error("Storage blocked");
			},
			clear() {
				throw new Error("Storage blocked");
			},
			key() {
				return null;
			},
			length: 0,
		};

		Object.defineProperty(globalThis, "localStorage", {
			value: throwingStorage,
			configurable: true,
			writable: true,
		});

		expect(() => recordActiveDay(new Date(2026, 11, 5))).not.toThrow();
		expect(() => recordFeedbackEngagement()).not.toThrow();
		expect(() => snoozeFeedbackPrompt()).not.toThrow();
		expect(() => dismissFeedbackPrompt()).not.toThrow();
		expect(() => completeFeedbackPrompt()).not.toThrow();
		expect(() => resetFeedbackPrompt()).not.toThrow();
		expect(shouldShowFeedbackPrompt()).toBe(false);
	});
});
