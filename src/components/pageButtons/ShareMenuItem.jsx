/* global gapi */

import AccountPlusIcon from "mdi-react/AccountPlusOutlineIcon";
import { getAccessToken } from "lib/googleAuth";

/**
 * Returns the page-menu Share item and loads Google's `drive-share` client
 * lazily on click instead of eagerly on every page mount.
 *
 * What: Opens Google Drive's native share settings dialog for `fileId`.
 * Why: Loading `gapi.load("drive-share")` on mount added unnecessary network
 * and script overhead to every read-only page view.
 * How: Defers `gapi.load("drive-share", ...)` until the user clicks "Share"
 * and keeps `window.share` populated for compatibility.
 */
export function useShareMenuItem({ fileId }) {
	return {
		title: "Share",
		handler: () => {
			if (typeof gapi === "undefined" || !gapi?.load) {
				console.error("Google API client (gapi) is not loaded");
				return;
			}
			gapi.load("drive-share", () => {
				const client = initPicker(fileId);
				client?.showSettingsDialog();
			});
		},
		icon: AccountPlusIcon,
	};
}

export function ShareMenuItem(props) {
	return useShareMenuItem(props);
}

function initPicker(fileId) {
	try {
		const oauthToken = getAccessToken();
		if (!oauthToken) {
			throw new Error("No Google access token available");
		}
		window.share = new gapi.drive.share.ShareClient();
		window.share.setOAuthToken(oauthToken);
		window.share.setItemIds([fileId]);
		return window.share;
	} catch (e) {
		console.error(e);
		return null;
	}
}
