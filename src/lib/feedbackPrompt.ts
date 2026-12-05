/**
 * Lightweight localStorage state and eligibility logic for the `/home`
 * in-app review and feedback prompt.
 *
 * What: Tracks unique active dashboard days, meaningful user engagements
 * (page saves, page creations, wiki creations), snooze expiration, and
 * permanent dismiss/completion flags under `"fulcrum-feedback-prompt-v1"`.
 * Why: Surfaces the feedback prompt only to genuinely active users without
 * adding Google Drive API calls or interrupting first-time visitors.
 * How: Persists a small JSON record in `localStorage` with defensive fallbacks
 * for corrupt JSON or blocked storage, and dispatches a custom `window` event
 * on updates so dev helpers can toggle the card live.
 */

export const FEEDBACK_PROMPT_STORAGE_KEY = "fulcrum-feedback-prompt-v1";
export const FEEDBACK_PROMPT_CHANGE_EVENT = "fulcrum:feedback-prompt-change";

export const ACTIVE_DAYS_THRESHOLD = 3;
export const ENGAGEMENT_THRESHOLD = 3;
export const MAX_TRACKED_ACTIVE_DAYS = 10;
export const SNOOZE_DURATION_MS = 14 * 24 * 60 * 60 * 1000;

export type FeedbackPromptStatus =
	| "idle"
	| "snoozed"
	| "completed"
	| "dismissed";

export interface FeedbackPromptState {
	activeDays: string[];
	engagementCount: number;
	status: FeedbackPromptStatus;
	snoozedUntil?: number;
}

declare global {
	interface Window {
		showFeedbackPrompt?: () => FeedbackPromptState;
		resetFeedbackPrompt?: () => FeedbackPromptState;
	}
}

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_STATUSES = new Set<FeedbackPromptStatus>([
	"idle",
	"snoozed",
	"completed",
	"dismissed",
]);

/**
 * Returns a fresh default state object for users with no saved feedback data.
 *
 * What: Creates a clean `FeedbackPromptState` with empty `activeDays`, zero
 * `engagementCount`, and `"idle"` status.
 * Why: Ensures callers never share mutable array references across reads.
 * How: Allocates a new object literal on each call.
 */
function createDefaultState(): FeedbackPromptState {
	return {
		activeDays: [],
		engagementCount: 0,
		status: "idle",
	};
}

/**
 * Formats a `Date` as a local `YYYY-MM-DD` calendar key.
 *
 * What: Converts a `Date` instance into a zero-padded local date string.
 * Why: Counts distinct user calendar days in the user's own timezone rather
 * than UTC rollovers.
 * How: Reads `getFullYear()`, `getMonth() + 1`, and `getDate()` and pads
 * single-digit month/day components with leading zeros.
 */
export function formatLocalDateKey(date: Date): string {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

/**
 * Normalizes untrusted parsed JSON into a valid `FeedbackPromptState`.
 *
 * What: Sanitizes each field of a decoded storage value and discards malformed
 * entries.
 * Why: Prevents corrupt or manually edited `localStorage` data from breaking
 * `/home` rendering or eligibility checks.
 * How: Validates field types, deduplicates `YYYY-MM-DD` dates capped to the
 * last `MAX_TRACKED_ACTIVE_DAYS`, and keeps `snoozedUntil` only for `"snoozed"`.
 */
function normalizeState(raw: unknown): FeedbackPromptState {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
		return createDefaultState();
	}

	const candidate = raw as Record<string, unknown>;

	const uniqueDays: string[] = [];
	const seenDays = new Set<string>();
	if (Array.isArray(candidate.activeDays)) {
		for (const item of candidate.activeDays) {
			if (
				typeof item === "string" &&
				DATE_KEY_RE.test(item) &&
				!seenDays.has(item)
			) {
				seenDays.add(item);
				uniqueDays.push(item);
			}
		}
	}
	const activeDays = uniqueDays.slice(-MAX_TRACKED_ACTIVE_DAYS);

	const engagementCount =
		typeof candidate.engagementCount === "number" &&
		Number.isFinite(candidate.engagementCount) &&
		candidate.engagementCount >= 0
			? Math.floor(candidate.engagementCount)
			: 0;

	const status: FeedbackPromptStatus =
		typeof candidate.status === "string" &&
		VALID_STATUSES.has(candidate.status as FeedbackPromptStatus)
			? (candidate.status as FeedbackPromptStatus)
			: "idle";

	const state: FeedbackPromptState = {
		activeDays,
		engagementCount,
		status,
	};

	if (
		status === "snoozed" &&
		typeof candidate.snoozedUntil === "number" &&
		Number.isFinite(candidate.snoozedUntil)
	) {
		state.snoozedUntil = candidate.snoozedUntil;
	}

	return state;
}

/**
 * Notifies mounted UI listeners that persisted feedback prompt state changed.
 *
 * What: Dispatches `FEEDBACK_PROMPT_CHANGE_EVENT` on `window`.
 * Why: Lets `FeedbackPromptCard` react immediately when dev console helpers
 * force or reset prompt visibility without reloading the page.
 * How: Guards against non-browser runtimes and wraps `dispatchEvent` in a
 * `try/catch` so storage operations never throw.
 */
function notifyStateChanged(): void {
	if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") {
		return;
	}
	try {
		window.dispatchEvent(new Event(FEEDBACK_PROMPT_CHANGE_EVENT));
	} catch {
		// Ignore environments without a constructible Event global.
	}
}

/**
 * Reads and validates the current feedback prompt state from `localStorage`.
 *
 * What: Loads `"fulcrum-feedback-prompt-v1"` and returns a normalized state.
 * Why: Centralizes safe storage parsing so all eligibility and mutation
 * helpers work even when storage is unavailable or corrupted.
 * How: Reads via `localStorage.getItem`, parses JSON inside `try/catch`, and
 * passes the result through `normalizeState`.
 */
export function readFeedbackPromptState(): FeedbackPromptState {
	try {
		if (typeof localStorage === "undefined") {
			return createDefaultState();
		}
		const raw = localStorage.getItem(FEEDBACK_PROMPT_STORAGE_KEY);
		if (!raw) {
			return createDefaultState();
		}
		return normalizeState(JSON.parse(raw));
	} catch {
		return createDefaultState();
	}
}

/**
 * Writes feedback prompt state to `localStorage` and broadcasts the change.
 *
 * What: Serializes `state` under `FEEDBACK_PROMPT_STORAGE_KEY`.
 * Why: Persists user activity and dismiss/snooze choices locally with zero
 * network overhead.
 * How: Calls `localStorage.setItem` inside `try/catch` (ignoring blocked or
 * full storage) and triggers `notifyStateChanged()`.
 */
function writeFeedbackPromptState(state: FeedbackPromptState): void {
	try {
		if (typeof localStorage !== "undefined") {
			localStorage.setItem(FEEDBACK_PROMPT_STORAGE_KEY, JSON.stringify(state));
		}
	} catch {
		// Gracefully ignore storage quota or privacy-mode errors.
	}
	notifyStateChanged();
}

/**
 * Records a signed-in dashboard visit for the current local calendar day.
 *
 * What: Adds today's `YYYY-MM-DD` string to `activeDays` if not already stored,
 * keeping at most the 10 most recent unique dates.
 * Why: Measures recurring usage across separate days to decide when to show
 * the feedback prompt.
 * How: Reads current state, exits early on duplicate dates, otherwise appends
 * and slices to `MAX_TRACKED_ACTIVE_DAYS` before persisting.
 */
export function recordActiveDay(now: Date = new Date()): FeedbackPromptState {
	const state = readFeedbackPromptState();
	const dateKey = formatLocalDateKey(now);

	if (state.activeDays.includes(dateKey)) {
		return state;
	}

	const nextState: FeedbackPromptState = {
		...state,
		activeDays: [...state.activeDays, dateKey].slice(-MAX_TRACKED_ACTIVE_DAYS),
	};
	writeFeedbackPromptState(nextState);
	return nextState;
}

/**
 * Increments the meaningful engagement counter for the feedback prompt.
 *
 * What: Adds `1` to `engagementCount` and persists the updated state.
 * Why: Tracks real product value moments (saving pages, creating pages,
 * creating wikis) so active users qualify even within fewer than 3 days.
 * How: Reads current state, increments `engagementCount`, and writes it back.
 */
export function recordFeedbackEngagement(): FeedbackPromptState {
	const state = readFeedbackPromptState();
	const nextState: FeedbackPromptState = {
		...state,
		engagementCount: state.engagementCount + 1,
	};
	writeFeedbackPromptState(nextState);
	return nextState;
}

/**
 * Determines whether the `/home` feedback prompt should be visible now.
 *
 * What: Evaluates both user status (`idle` or expired `snoozed`) and the
 * activity threshold (`>= 3` active days or `>= 3` engagements).
 * Why: Ensures new users are never interrupted while returning active users
 * see the prompt at most once per 14-day snooze window until dismissed or done.
 * How: Reads persisted state and compares `status`, `snoozedUntil`,
 * `activeDays.length`, and `engagementCount` against `now`.
 */
export function shouldShowFeedbackPrompt(now: number = Date.now()): boolean {
	const state = readFeedbackPromptState();

	const isStatusEligible =
		state.status === "idle" ||
		(state.status === "snoozed" &&
			typeof state.snoozedUntil === "number" &&
			now >= state.snoozedUntil);

	if (!isStatusEligible) {
		return false;
	}

	return (
		state.activeDays.length >= ACTIVE_DAYS_THRESHOLD ||
		state.engagementCount >= ENGAGEMENT_THRESHOLD
	);
}

/**
 * Hides the feedback prompt for 14 days.
 *
 * What: Sets `status` to `"snoozed"` and `snoozedUntil` to `now + 14 days`.
 * Why: Respects users who click "Not now" or "Maybe later" without losing
 * their accumulated activity counts.
 * How: Updates persisted state with `now + SNOOZE_DURATION_MS`.
 */
export function snoozeFeedbackPrompt(
	now: number = Date.now(),
): FeedbackPromptState {
	const state = readFeedbackPromptState();
	const nextState: FeedbackPromptState = {
		...state,
		status: "snoozed",
		snoozedUntil: now + SNOOZE_DURATION_MS,
	};
	writeFeedbackPromptState(nextState);
	return nextState;
}

/**
 * Permanently hides the feedback prompt after the user opts out.
 *
 * What: Marks `status` as `"dismissed"` and clears any `snoozedUntil` timestamp.
 * Why: Guarantees users who close or dismiss the card are not asked again.
 * How: Persists the updated state without `snoozedUntil`.
 */
export function dismissFeedbackPrompt(): FeedbackPromptState {
	const state = readFeedbackPromptState();
	const nextState: FeedbackPromptState = {
		activeDays: state.activeDays,
		engagementCount: state.engagementCount,
		status: "dismissed",
	};
	writeFeedbackPromptState(nextState);
	return nextState;
}

/**
 * Permanently marks the feedback prompt complete after a feedback action.
 *
 * What: Marks `status` as `"completed"` and clears any `snoozedUntil` timestamp.
 * Why: Stops showing the prompt once the user has clicked through to the
 * Marketplace, email, or feedback form.
 * How: Persists the updated state without `snoozedUntil`.
 */
export function completeFeedbackPrompt(): FeedbackPromptState {
	const state = readFeedbackPromptState();
	const nextState: FeedbackPromptState = {
		activeDays: state.activeDays,
		engagementCount: state.engagementCount,
		status: "completed",
	};
	writeFeedbackPromptState(nextState);
	return nextState;
}

/**
 * Clears all stored feedback prompt state back to defaults.
 *
 * What: Removes `"fulcrum-feedback-prompt-v1"` from `localStorage` and notifies
 * listeners.
 * Why: Supports clean unit tests and local developer resets via
 * `window.resetFeedbackPrompt()`.
 * How: Calls `localStorage.removeItem` inside `try/catch` and broadcasts
 * `FEEDBACK_PROMPT_CHANGE_EVENT`.
 */
export function resetFeedbackPrompt(): FeedbackPromptState {
	try {
		if (typeof localStorage !== "undefined") {
			localStorage.removeItem(FEEDBACK_PROMPT_STORAGE_KEY);
		}
	} catch {
		// Gracefully ignore storage errors.
	}
	notifyStateChanged();
	return createDefaultState();
}

/**
 * Forces the feedback prompt into an eligible visible state for local testing.
 *
 * What: Resets `status` to `"idle"`, clears `snoozedUntil`, and guarantees
 * `engagementCount >= ENGAGEMENT_THRESHOLD`.
 * Why: Lets developers preview all card states immediately on `/home` via
 * `window.showFeedbackPrompt()` without waiting 3 days or editing storage.
 * How: Writes the eligible state to `localStorage` and broadcasts the change
 * event so any mounted `FeedbackPromptCard` appears right away.
 */
export function forceShowFeedbackPrompt(): FeedbackPromptState {
	const state = readFeedbackPromptState();
	const nextState: FeedbackPromptState = {
		activeDays: state.activeDays,
		engagementCount: Math.max(state.engagementCount, ENGAGEMENT_THRESHOLD),
		status: "idle",
	};
	writeFeedbackPromptState(nextState);
	return nextState;
}

/**
 * Registers dev-only console helpers on `window` for testing the feedback card.
 *
 * What: Exposes `window.showFeedbackPrompt()` and `window.resetFeedbackPrompt()`
 * when Vite is running in development mode (`import.meta.env.DEV`).
 * Why: Provides a zero-friction way to test the `/home` feedback prompt during
 * local development without exposing debug globals in production builds.
 * How: Checks `Boolean(import.meta.env?.DEV)` and `typeof window !== "undefined"`
 * before attaching both helper functions to `window`.
 */
export function registerDevFeedbackPromptHelpers(): void {
	if (!import.meta.env?.DEV || typeof window === "undefined") {
		return;
	}

	window.showFeedbackPrompt = () => {
		const state = forceShowFeedbackPrompt();
		console.info("[Fulcrum] Feedback prompt forced visible on /home.");
		return state;
	};

	window.resetFeedbackPrompt = () => {
		const state = resetFeedbackPrompt();
		console.info("[Fulcrum] Feedback prompt state reset.");
		return state;
	};
}
