import {
	hintMap2HintMapAppConfig,
	mergeHintData,
} from "components/gsuite-components/hint/hint-helpers";
import { hints as defaultHints } from "lib/constants/hints";
import type { AppState } from "types/app-state";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { initialAppState } from "./initial-state";

const PERSIST_KEY = "@reactn";

export type AppStore = AppState;

function migrateLegacyPersistValue(raw: string | null): string | null {
	if (!raw) return raw;
	try {
		const parsed = JSON.parse(raw);
		if (parsed && typeof parsed === "object" && "state" in parsed) {
			return raw;
		}
		return JSON.stringify({ state: parsed, version: 0 });
	} catch {
		return raw;
	}
}

const legacyAwareStorage = createJSONStorage(() => ({
	getItem: (name: string) => {
		const value = localStorage.getItem(name);
		return migrateLegacyPersistValue(value);
	},
	setItem: (name: string, value: string) => {
		localStorage.setItem(name, value);
	},
	removeItem: (name: string) => {
		localStorage.removeItem(name);
	},
}));

/**
 * Rehydrates persisted `hints` by merging only their read flags (`unread: false`)
 * onto the current `defaultHints` definitions.
 *
 * Prevents stale `localStorage` snapshots from keeping outdated hint ranks, copy,
 * or omitting newly added hints (e.g. `editor.toolbar`) before `initHints()` finishes.
 */
export function mergePersistedHints(
	persistedHints: AppState["hints"] | undefined,
	fallbackHints: AppState["hints"],
): AppState["hints"] {
	if (!persistedHints || Object.keys(persistedHints).length === 0) {
		return fallbackHints;
	}
	return mergeHintData(
		defaultHints,
		hintMap2HintMapAppConfig(persistedHints),
	);
}

export const useAppStore = create<AppStore>()(
	persist(
		() => ({
			...initialAppState,
		}),
		{
			name: PERSIST_KEY,
			storage: legacyAwareStorage,
			partialize: (state) => ({
				hints: state.hints,
			}),
			merge: (persistedState, currentState) => {
				const persisted = persistedState as Partial<AppState> | undefined;
				return {
					...currentState,
					...persisted,
					hints: mergePersistedHints(persisted?.hints, currentState.hints),
				};
			},
		},
	),
);

export function getAppState(): AppState {
	return useAppStore.getState();
}

export function setAppState(partial: Partial<AppState>): void {
	useAppStore.setState(partial);
}

export function resetAppStore(overrides: Partial<AppState> = {}): void {
	useAppStore.setState({ ...initialAppState, ...overrides });
}
