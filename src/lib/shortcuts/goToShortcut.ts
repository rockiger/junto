import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { hasOpenOverlay, isEditableTarget, type KeyChord } from "./keyboard";

/** `g` then a letter opens a sidebar destination. It does not change the page. */
export const GO_TO_ROUTES = {
	h: "/home",
	s: "/starred",
	a: "/archive",
	m: "/shared-with-me",
} as const;

export type GoToRoute = (typeof GO_TO_ROUTES)[keyof typeof GO_TO_ROUTES];

const GO_TO_TIMEOUT_MS = 1000;

export type GoStep = {
	pending: boolean;
	route: GoToRoute | null;
	/** True when this key is part of the sequence and must not trigger another shortcut. */
	handled: boolean;
};

/**
 * Advances the `g …` sequence.
 * A second `g` restarts it. Any other unmatched key cancels it and stays available
 * for shortcuts such as `e`.
 */
export function stepGoSequence(pending: boolean, event: KeyChord): GoStep {
	const unmodified =
		!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey;
	if (!unmodified) {
		return { pending: false, route: null, handled: false };
	}

	if (event.key === "g") {
		if (event.repeat) {
			return { pending, route: null, handled: pending };
		}
		return { pending: true, route: null, handled: true };
	}

	if (!pending || event.repeat) {
		return { pending: false, route: null, handled: false };
	}

	const route = GO_TO_ROUTES[event.key as keyof typeof GO_TO_ROUTES];
	if (route) return { pending: false, route, handled: true };
	return { pending: false, route: null, handled: false };
}

/**
 * Listens for `g` followed by `h`, `s`, `a`, or `m`.
 * Skipped while typing or while a dialog is open. The sequence expires after one second.
 */
export function useGoToShortcut() {
	const navigate = useNavigate();
	const pendingRef = useRef(false);
	const timerRef = useRef<number | null>(null);

	useEffect(() => {
		function clearTimer() {
			if (timerRef.current === null) return;
			window.clearTimeout(timerRef.current);
			timerRef.current = null;
		}

		function onKeyDown(event: KeyboardEvent) {
			if (isEditableTarget(event.target) || hasOpenOverlay()) {
				pendingRef.current = false;
				clearTimer();
				return;
			}

			const step = stepGoSequence(pendingRef.current, event);
			pendingRef.current = step.pending;
			if (step.pending) {
				clearTimer();
				timerRef.current = window.setTimeout(() => {
					pendingRef.current = false;
					timerRef.current = null;
				}, GO_TO_TIMEOUT_MS);
			} else {
				clearTimer();
			}

			if (!step.handled) return;
			event.preventDefault();
			if (step.route) void navigate({ to: step.route });
		}

		window.addEventListener("keydown", onKeyDown);
		return () => {
			window.removeEventListener("keydown", onKeyDown);
			clearTimer();
		};
	}, [navigate]);
}
