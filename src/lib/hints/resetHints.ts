/**
 * Localhost-only developer utility to reset onboarding hints for the current user.
 *
 * Exposed as `window.resetHints()` only when running on localhost so developers
 * can test the first-time onboarding flow repeatedly without manually editing
 * localStorage or Google Drive's hidden `appDataFolder`.
 */

import { cloneHintMap } from "components/gsuite-components/hint/hint-helpers";
import { hints as defaultHints } from "lib/constants/hints";
import { getAppState, setAppState } from "store/app-store";

export interface ResetHintsResult {
	localReset: boolean;
	remoteReset: boolean;
	hintsFileId: string;
}

declare global {
	interface Window {
		resetHints?: () => Promise<ResetHintsResult>;
	}
}

const LOCALHOST_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/**
 * Checks whether a hostname refers to the local machine.
 *
 * Used to restrict debug helpers like `window.resetHints()` to local development
 * and local previews while never exposing them on production domains.
 *
 * @param hostname `window.location.hostname` value to inspect.
 * @returns `true` if `hostname` is a localhost address.
 */
export function isLocalhostHostname(hostname: string): boolean {
	return LOCALHOST_HOSTNAMES.has(hostname.toLowerCase());
}

/**
 * Resets all onboarding hints back to `unread: true` for the current user.
 *
 * Resets both local Zustand/localStorage state (`hints` + `hintCounter`) and,
 * when a Drive `appDataFolder/hints.json` file is reachable, overwrites it with
 * `{}` so the reset survives page reloads. Dynamically imports `lib/gdrive` so
 * calling bootstrap registration stays lightweight and test-friendly.
 *
 * @returns Status summary indicating whether local and remote Drive state were reset.
 */
export async function resetHintsForCurrentUser(): Promise<ResetHintsResult> {
	const freshHints = cloneHintMap(defaultHints);
	setAppState({
		hints: freshHints,
		hintCounter: 0,
	});

	let hintsFileId = getAppState().hintsFileId;
	let remoteReset = false;

	try {
		const { listAppDataFiles, updateAppDataFile } = await import("lib/gdrive");

		if (!hintsFileId) {
			const appDataFiles = await listAppDataFiles();
			const hintsFile = appDataFiles.find(
				(file: { name?: string; id: string }) => file.name === "hints.json",
			);
			if (hintsFile?.id) {
				hintsFileId = hintsFile.id;
				setAppState({ hintsFileId });
			}
		}

		if (hintsFileId) {
			await updateAppDataFile(hintsFileId, {});
			remoteReset = true;
		}
	} catch (error) {
		console.warn(
			"[Fulcrum] Hints reset locally, but updating Drive appDataFolder/hints.json failed (are you signed in?).",
			error,
		);
	}

	console.info(
		remoteReset
			? "[Fulcrum] Hints reset locally and in Google Drive (appDataFolder/hints.json)."
			: "[Fulcrum] Hints reset locally. Sign in first if you also want to clear Drive appDataFolder/hints.json.",
	);

	return {
		localReset: true,
		remoteReset,
		hintsFileId,
	};
}

/**
 * Attaches `window.resetHints()` when running on localhost.
 *
 * Safe to call unconditionally during app bootstrap; becomes a no-op outside localhost.
 */
export function registerLocalhostHintConsoleHelper(): void {
	if (
		typeof window === "undefined" ||
		!isLocalhostHostname(window.location.hostname)
	) {
		return;
	}
	window.resetHints = resetHintsForCurrentUser;
}
