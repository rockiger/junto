import { describe, expect, it, mock } from "bun:test";
import { render } from "@testing-library/react";

import GoogleLogin from "./googleLogin";

let mockIsSignedIn = false;

mock.module("lib/googleAuth", () => ({
	useGoogleAuth: () => ({
		signIn: mock(() => {}),
		signOut: mock(() => {}),
		isReady: true,
		isSignedIn: mockIsSignedIn,
		isSigningIn: false,
		userId: "",
	}),
}));

describe("GoogleLogin", () => {
	it("renders without crashing", () => {
		render(<GoogleLogin buttonText="Sign in" />);
	});

	it("has a signin button", () => {
		mockIsSignedIn = false;
		render(<GoogleLogin buttonText="Sign in" />);
		expect(document.getElementById("authorize_button")).toBeTruthy();
	});

	it("has a signout button when signed in", () => {
		mockIsSignedIn = true;
		render(<GoogleLogin buttonText="Sign in" />);
		expect(document.getElementById("LogoutButton")).toBeTruthy();
		mockIsSignedIn = false;
	});
});
