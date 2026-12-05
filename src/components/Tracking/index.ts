import type { RegisteredRouter } from "@tanstack/react-router";

function isTrackingEnabled() {
	return !import.meta.env.DEV && typeof window.gtag === "function";
}

function gtag(...args: unknown[]) {
	window.gtag?.(...args);
}

export function pageView(path: string) {
	if (!isTrackingEnabled()) return;

	gtag("event", "page_view", {
		page_title: document.title,
		page_location: window.location.href,
		page_path: path,
	});
}

/**
 * Sends a custom Google Analytics 4 event through `window.gtag`.
 *
 * What: Emits an event with `action` as the GA4 event name plus `event_category`
 * and optional `event_label` parameters (including `"Activation"` funnel events
 * such as `"First Wiki Created"`, `"Wiki Created"`, `"Page Created"`,
 * `"Page Saved"`, `"Connect AI Opened"`, `"MCP URL Copied"`, and
 * `"Cursor Config Copied"`, plus `"Feedback"` prompt events `"Shown"`,
 * `"Positive"`, `"Improve"`, `"Marketplace Clicked"`, `"Email Clicked"`,
 * `"Form Clicked"`, `"Snoozed"`, and `"Dismissed"`).
 * Why: Keeps funnel and feature tracking lightweight and consistent with the
 * existing `Event(category, action, label?)` API used across the app without
 * adding external analytics libraries.
 * How: No-ops during local Vite dev (`import.meta.env.DEV`) or when `gtag` is
 * unavailable; otherwise forwards directly to `window.gtag("event", ...)`.
 */
export function Event(category: string, action: string, label?: string) {
	if (!isTrackingEnabled()) return;

	gtag("event", action, {
		event_category: category,
		...(label ? { event_label: label } : {}),
	});
}

export function setupRouterPageTracking(router: RegisteredRouter) {
	if (!isTrackingEnabled()) return () => {};

	// Initial page_view is sent by the gtag `config` call in index.html.
	return router.subscribe("onResolved", (event) => {
		if (event.pathChanged) {
			const { pathname, searchStr } = event.toLocation;
			pageView(`${pathname}${searchStr}`);
		}
	});
}
