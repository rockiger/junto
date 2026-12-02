/**
 * Helper utilities for computing and formatting page statistics.
 *
 * What: Provides pure word-counting and date/number formatting helpers for the
 * page menu statistics footer.
 * Why: Keeps formatting and word-counting logic decoupled from React components
 * so it is easy to test and reuse.
 * How: Uses whitespace splitting for word counts and `date-fns` for consistent
 * date formatting across the app.
 */
import { format, isValid } from "date-fns";

const MISSING_VALUE = "—";

/**
 * Counts the number of words in plain text.
 *
 * What: Returns the number of whitespace-separated tokens in `text`.
 * Why: Displays an accurate word count for the current wiki page body.
 * How: Trims leading/trailing whitespace, returns `0` for empty input, and
 * splits on one or more Unicode whitespace characters.
 */
export function countWords(text: string): number {
	const trimmed = text.trim();
	if (!trimmed) return 0;
	return trimmed.split(/\s+/).length;
}

/**
 * Parses an ISO timestamp into a valid `Date`, or `null` if missing/invalid.
 *
 * What: Guards date formatting against empty strings or malformed timestamps.
 * Why: Drive metadata may be absent in older persisted caches or tests.
 * How: Constructs a `Date` and validates it with `date-fns` `isValid`.
 */
function parseTimestamp(isoString?: string | null): Date | null {
	if (!isoString) return null;
	const parsed = new Date(isoString);
	return isValid(parsed) ? parsed : null;
}

/**
 * Formats an ISO timestamp as a compact date for the menu footer.
 *
 * What: Converts an ISO timestamp to e.g. `"Dec 2, 2026"`, or `"—"` if invalid.
 * Why: Keeps the statistics rows compact enough to sit on one line in the menu.
 * How: Validates via `parseTimestamp` and formats with `date-fns` `format`.
 */
export function formatStatDate(isoString?: string | null): string {
	const date = parseTimestamp(isoString);
	if (!date) return MISSING_VALUE;
	return format(date, "MMM d, yyyy");
}

/**
 * Formats an ISO timestamp with time for hover tooltips.
 *
 * What: Converts an ISO timestamp to e.g. `"Dec 2, 2026, 17:07"`, or `undefined`.
 * Why: Lets users inspect the exact edit/creation time on hover without
 * cluttering the compact menu footer.
 * How: Validates via `parseTimestamp` and formats with `date-fns` `format`.
 */
export function formatStatDateTime(
	isoString?: string | null,
): string | undefined {
	const date = parseTimestamp(isoString);
	if (!date) return undefined;
	return format(date, "MMM d, yyyy, HH:mm");
}

/**
 * Formats a word count with thousands separators.
 *
 * What: Converts a numeric word count into a readable string (e.g. `"1,234"`).
 * Why: Improves scannability for longer wiki pages.
 * How: Uses `Intl.NumberFormat("en-US")` to match the English UI copy.
 */
export function formatWordCount(count: number): string {
	return new Intl.NumberFormat("en-US").format(Math.max(0, Math.floor(count)));
}
