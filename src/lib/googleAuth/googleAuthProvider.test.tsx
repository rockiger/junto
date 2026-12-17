import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	spyOn,
} from "bun:test";
import { act, cleanup, render, waitFor } from "@testing-library/react";

import { useContext } from "react";
import * as gapiClient from "./gapiClient";
import { GoogleAuthContext, GoogleAuthProvider } from "./googleAuthProvider";
import * as postSignInInit from "./postSignInInit";
import * as userInfoApi from "./userInfo";

function AuthStateProbe() {
	// Read `GoogleAuthContext` directly so global `mock.module("lib/googleAuth")`
	// in other test files cannot clobber the re-exported `useGoogleAuth` binding.
	const auth = useContext(GoogleAuthContext);
	if (!auth) {
		throw new Error("Missing GoogleAuthContext");
	}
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
	let mockSignedInResponse = false;
	let resolveGapiInit: (() => void) | null = null;
	let spies: Array<{ mockRestore: () => void }> = [];

	beforeEach(() => {
		window.localStorage.clear();
		mockSignedInResponse = false;
		resolveGapiInit = null;

		spies = [
			spyOn(gapiClient, "applyTokenToGapiClient").mockImplementation(() => {}),
			spyOn(gapiClient, "ensureGapiClient").mockImplementation(
				() =>
					new Promise<void>((resolve) => {
						resolveGapiInit = resolve;
					}),
			),
			spyOn(gapiClient, "getGapiAuthInstance").mockImplementation(
				() =>
					({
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
					}) as unknown as ReturnType<typeof gapiClient.getGapiAuthInstance>,
			),
			spyOn(userInfoApi, "clearCachedUserInfo").mockImplementation(() => {}),
			spyOn(userInfoApi, "fetchUserInfo").mockImplementation(() =>
				Promise.resolve({ sub: "user-123", email: "user@example.com" }),
			),
			spyOn(postSignInInit, "resetPostSignInInit").mockImplementation(() => {}),
			spyOn(postSignInInit, "runPostSignInInit").mockImplementation(() =>
				Promise.resolve(),
			),
		];
	});

	afterEach(() => {
		cleanup();
		for (const spy of spies) {
			spy.mockRestore();
		}
		spies = [];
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

		await act(async () => {
			resolveGapiInit?.();
		});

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

		await act(async () => {
			resolveGapiInit?.();
		});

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

		await act(async () => {
			resolveGapiInit?.();
		});

		await waitFor(() => {
			expect(getByTestId("isReady").textContent).toBe("true");
		});
		expect(getByTestId("isSignedIn").textContent).toBe("false");
		expect(getByTestId("isSigningIn").textContent).toBe("false");
		expect(getByTestId("sessionExpired").textContent).toBe("false");
	});
});
