import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import { cleanup, render, waitFor } from "@testing-library/react";

let mockSignedInResponse = false;
let resolveGapiInit: (() => void) | null = null;

mock.module("./gapiClient", () => ({
	applyTokenToGapiClient: mock(() => {}),
	ensureGapiClient: mock(
		() =>
			new Promise<void>((resolve) => {
				resolveGapiInit = resolve;
			}),
	),
	getGapiAuthInstance: mock(() => ({
		isSignedIn: {
			get: () => mockSignedInResponse,
			listen: () => {},
		},
		signIn: () => Promise.resolve(),
		signOut: () => Promise.resolve(),
		currentUser: {
			get: () => ({
				getAuthResponse: () => ({ access_token: "test-token" }),
			}),
		},
	})),
}));

mock.module("./userInfo", () => ({
	clearCachedUserInfo: mock(() => {}),
	fetchUserInfo: mock(() =>
		Promise.resolve({ sub: "user-123", email: "user@example.com" }),
	),
}));

mock.module("./postSignInInit", () => ({
	resetPostSignInInit: mock(() => {}),
	runPostSignInInit: mock(() => Promise.resolve()),
}));

import { GoogleAuthProvider, useGoogleAuth } from "./googleAuthProvider";

function AuthStateProbe() {
	const auth = useGoogleAuth();
	return (
		<div>
			<span data-testid="isSignedIn">{String(auth.isSignedIn)}</span>
			<span data-testid="isSigningIn">{String(auth.isSigningIn)}</span>
			<span data-testid="isReady">{String(auth.isReady)}</span>
			<span data-testid="sessionExpired">{String(auth.sessionExpired)}</span>
		</div>
	);
}

describe("GoogleAuthProvider optimistic auth", () => {
	beforeEach(() => {
		window.localStorage.clear();
		mockSignedInResponse = false;
		resolveGapiInit = null;
	});

	afterEach(() => {
		cleanup();
	});

	it("starts optimistically signed in when auth hint is stored and verifies in background", async () => {
		window.localStorage.setItem("fulcrum-last-auth-hint", "true");
		mockSignedInResponse = true;

		const { getByTestId } = render(
			<GoogleAuthProvider>
				<AuthStateProbe />
			</GoogleAuthProvider>,
		);

		// Immediate initial render uses cached auth hint without spinner or API readiness.
		expect(getByTestId("isSignedIn").textContent).toBe("true");
		expect(getByTestId("isSigningIn").textContent).toBe("false");
		expect(getByTestId("isReady").textContent).toBe("false");
		expect(getByTestId("sessionExpired").textContent).toBe("false");

		resolveGapiInit?.();

		await waitFor(() => {
			expect(getByTestId("isReady").textContent).toBe("true");
		});
		expect(getByTestId("isSignedIn").textContent).toBe("true");
		expect(getByTestId("sessionExpired").textContent).toBe("false");
		expect(window.localStorage.getItem("fulcrum-last-auth-hint")).toBe("true");
	});

	it("clears auth hint and flags sessionExpired when background check fails", async () => {
		window.localStorage.setItem("fulcrum-last-auth-hint", "true");
		mockSignedInResponse = false;

		const { getByTestId } = render(
			<GoogleAuthProvider>
				<AuthStateProbe />
			</GoogleAuthProvider>,
		);

		expect(getByTestId("isSignedIn").textContent).toBe("true");

		resolveGapiInit?.();

		await waitFor(() => {
			expect(getByTestId("isReady").textContent).toBe("true");
		});
		expect(getByTestId("isSignedIn").textContent).toBe("false");
		expect(getByTestId("sessionExpired").textContent).toBe("true");
		expect(window.localStorage.getItem("fulcrum-last-auth-hint")).toBeNull();
	});

	it("starts signed out when no auth hint exists", async () => {
		mockSignedInResponse = false;

		const { getByTestId } = render(
			<GoogleAuthProvider>
				<AuthStateProbe />
			</GoogleAuthProvider>,
		);

		expect(getByTestId("isSignedIn").textContent).toBe("false");
		expect(getByTestId("isSigningIn").textContent).toBe("true");
		expect(getByTestId("isReady").textContent).toBe("false");

		resolveGapiInit?.();

		await waitFor(() => {
			expect(getByTestId("isReady").textContent).toBe("true");
		});
		expect(getByTestId("isSignedIn").textContent).toBe("false");
		expect(getByTestId("isSigningIn").textContent).toBe("false");
		expect(getByTestId("sessionExpired").textContent).toBe("false");
	});
});
