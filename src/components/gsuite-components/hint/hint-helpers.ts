/**
 * Pure data structures and state-transition helpers for Fulcrum's hint system.
 *
 * Kept free of React, DOM, and Google Drive runtime dependencies so hint logic
 * can be shared cleanly across UI components, auth init, localhost reset tools,
 * and fast headless unit tests.
 */

import _ from "lib/helper/globals";

/** Maximum number of hints shown and dismissed within a single browser session. */
export const MAX_HINTS_PER_SESSION = 3;

export interface HintData {
	unread: boolean;
	message: string;
	rank: number;
	title: string;
}

/**
 * Two-dimensional map of hints grouped by UI scope and hint ID.
 *
 * The first key represents the app area/scope (e.g. `"dashboard"`, `"wiki_page"`),
 * and the second key represents an individual hint within that scope.
 */
export interface HintMap {
	[key: string]: { [key: string]: HintData };
}

/**
 * Compact persistence format stored in Google Drive `appDataFolder/hints.json`.
 *
 * Stores only read hints (`unread: false`) so newly added default hints remain
 * unread when merged with existing user config.
 */
export interface HintMapAppConfig {
	[key: string]: { [key: string]: { unread: boolean } };
}

/**
 * Produces a safe fallback `HintData` object when a referenced hint does not exist.
 */
export const emptyHint = (): HintData => ({
	message: "",
	rank: -1,
	title: "",
	unread: false,
});

/**
 * Returns a deep clone of a `HintMap` so callers never mutate shared default constants
 * or Zustand state in place.
 */
export const cloneHintMap = (hints: HintMap): HintMap => _.cloneDeep(hints);

/**
 * Decides whether the hint with `currentId` should currently be displayed.
 *
 * Enforces two UX rules: at most `MAX_HINTS_PER_SESSION` hints are dismissed per
 * session, and within a scope only the lowest-rank unread hint is shown at a time.
 *
 * @param currentId Identifier of the hint rendered by a `<Hint>` instance.
 * @param scopedHints All hints registered for the current scope.
 * @param showedHints Number of hints already dismissed in the current session.
 * @returns `true` if this hint is next in line and should show its indicator.
 */
export const showHint = (
	currentId: string,
	scopedHints?: { [key: string]: HintData },
	showedHints = 0,
): boolean => {
	if (showedHints >= MAX_HINTS_PER_SESSION || !scopedHints) {
		return false;
	}
	const unreadHints = Object.entries(scopedHints)
		.filter(([, data]) => data.unread)
		.map(([id, data]) => ({ ...data, id }));
	const sortedHints = _.sortBy(unreadHints, ["rank", "title", "message"]);
	return sortedHints[0]?.id === currentId;
};

/**
 * Merges persisted user hint read-states (`hintsAppData`) onto the default `HintMap`
 * without mutating either input.
 *
 * Deep-clones `hints` first so default hint definitions stay untouched for resets
 * and subsequent sign-ins.
 *
 * @param hints Default hint definitions.
 * @param hintsAppData Persisted read-state overrides loaded from Drive `appDataFolder`.
 * @returns A fresh `HintMap` reflecting which hints have already been read.
 */
export const mergeHintData = (
	hints: HintMap,
	hintsAppData: HintMapAppConfig,
): HintMap => {
	const clonedHints = cloneHintMap(hints);
	if (_.isEmpty(clonedHints) || _.isEmpty(hintsAppData)) {
		return clonedHints;
	}
	return _.merge(clonedHints, hintsAppData);
};

/**
 * Safely parses raw JSON text downloaded from `appDataFolder/hints.json`.
 *
 * Falls back to `{}` when the file is empty, corrupted, or contains a non-object
 * JSON value (such as `"false"` from legacy broken initialization) so sign-in never fails.
 *
 * @param raw Raw file contents returned by `downloadFile`.
 * @returns Validated `HintMapAppConfig` object (or `{}` on invalid input).
 */
export const parseHintAppConfig = (raw: string): HintMapAppConfig => {
	if (!raw || typeof raw !== "string") {
		return {};
	}
	try {
		const parsed: unknown = JSON.parse(raw);
		if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
			return parsed as HintMapAppConfig;
		}
		return {};
	} catch {
		return {};
	}
};

/**
 * Returns a new `HintMap` with the specified hint marked as read (`unread: false`).
 *
 * Clones before updating so Zustand selectors receive a new object reference and
 * React re-renders reliably. Returns the original reference unchanged if the path
 * does not exist.
 *
 * @param hints Current hint map from state.
 * @param id Hint identifier within `scope`.
 * @param scope Hint scope name.
 * @returns Updated `HintMap` copy (or original `hints` if the key does not exist).
 */
export const makeHintRead = (
	hints: HintMap,
	id: string,
	scope: string,
): HintMap => {
	if (_.has(hints, `${scope}.${id}.unread`)) {
		return _.set(cloneHintMap(hints), `${scope}.${id}.unread`, false);
	}
	return hints;
};

/**
 * Returns a new `HintMapAppConfig` with the specified hint marked as read (`unread: false`),
 * validated against the known `hints` map.
 *
 * Clones `hintAppConfig` before mutating so callers retain pure state updates.
 *
 * @param hintAppConfig Existing compact app-config map.
 * @param hints Full hint map used to verify that `scope.id` exists.
 * @param id Hint identifier within `scope`.
 * @param scope Hint scope name.
 * @returns Updated `HintMapAppConfig` copy (or original config if invalid).
 */
export const makeHintConfigRead = (
	hintAppConfig: HintMapAppConfig,
	hints: HintMap,
	id: string,
	scope: string,
): HintMapAppConfig => {
	if (_.has(hints, `${scope}.${id}.unread`)) {
		return _.set(_.cloneDeep(hintAppConfig), `${scope}.${id}.unread`, false);
	}
	return hintAppConfig;
};

/**
 * Extracts only the read hints (`unread: false`) from a full `HintMap` into the
 * minimal `HintMapAppConfig` format persisted to Google Drive.
 *
 * Omitting unread hints keeps `hints.json` small and ensures newly added hints in
 * future releases default to `unread: true`.
 *
 * @param hints Current full `HintMap`.
 * @returns Compact `HintMapAppConfig` containing only read entries.
 */
export const hintMap2HintMapAppConfig = (hints: HintMap): HintMapAppConfig => {
	const hintMap2HintMapAppConfigHelper = (scopeHints: {
		[key: string]: HintData;
	}) =>
		_.reduce(
			scopeHints,
			(acc, val, key) => {
				const isRead = !val.unread;
				if (isRead) {
					return { ...acc, [key]: { unread: false } };
				}
				return acc;
			},
			{},
		);

	return _.reduce(
		hints,
		(acc, val, key) => {
			const scopeConfig = hintMap2HintMapAppConfigHelper(val);
			if (_.isEmpty(scopeConfig)) {
				return acc;
			}
			return { ...acc, [key]: scopeConfig };
		},
		{},
	);
};
