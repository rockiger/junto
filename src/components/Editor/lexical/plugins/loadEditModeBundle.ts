/**
 * Singleton preloader and React.lazy wrappers for `EditModeBundle`.
 *
 * What: Provides `preloadEditModeBundle()` (for hover/focus preloading on the
 * Edit button) alongside `LazyEditModeToolbar` and `LazyEditModeOverlays`.
 * Why: Sharing one dynamic import promise ensures Vite emits a single
 * edit-mode chunk and avoids redundant chunk loads when toggling edit mode.
 * How: Caches the `import("./EditModeBundle")` promise in module scope.
 */

import { lazy } from "react";

type EditModeBundleModule = typeof import("./EditModeBundle");

let editModeBundlePromise: Promise<EditModeBundleModule> | null = null;

/**
 * Starts loading the edit-mode plugin chunk ahead of time (safe to call
 * repeatedly on hover/focus).
 */
export function preloadEditModeBundle(): Promise<EditModeBundleModule> {
	if (!editModeBundlePromise) {
		editModeBundlePromise = import("./EditModeBundle").catch((error) => {
			editModeBundlePromise = null;
			throw error;
		});
	}
	return editModeBundlePromise;
}

export const LazyEditModeToolbar = lazy(() =>
	preloadEditModeBundle().then((module) => ({
		default: module.EditModeToolbar,
	})),
);

export const LazyEditModeOverlays = lazy(() =>
	preloadEditModeBundle().then((module) => ({
		default: module.EditModeOverlays,
	})),
);
