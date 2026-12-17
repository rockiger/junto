import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
	type ReactNode,
} from "react";
import { clearDriveBlobCache } from "lib/driveBlobCache";
import { clearPageContentCache } from "lib/pageContentStore";
import { queryClient } from "lib/query/query-client";
import { resetAppStore } from "store/app-store";

import * as gapiClient from "./gapiClient";
import * as postSignInInit from "./postSignInInit";
import * as userInfoApi from "./userInfo";

const LAST_AUTH_HINT_KEY = "fulcrum-last-auth-hint";

/**
 * Reads the persisted UI hint indicating whether the user was signed in during
 * their previous session.
 *
 * What: Returns `true` if the last confirmed auth state was signed-in.
 * Why: Allows the app shell and `/` redirect to render the signed-in view
 * immediately on page load instead of flashing the logged-out landing page
 * while `gapi` initializes in the background.
 * How: Reads a boolean string flag (never a token) from `localStorage`,
 * falling back to `false` when storage is unavailable.
 */
function readLastAuthHint(): boolean {
	try {
		return window.localStorage.getItem(LAST_AUTH_HINT_KEY) === "true";
	} catch {
		return false;
	}
}

/**
 * Persists or clears the optimistic sign-in UI hint in `localStorage`.
 *
 * What: Stores `"true"` after verified sign-in and removes the key on sign-out
 * or failed background verification.
 * Why: Keeps the optimistic initial render aligned with the user's actual
 * session state across reloads.
 * How: Writes to or deletes from `localStorage` inside a `try/catch` guard.
 */
function writeLastAuthHint(signedIn: boolean): void {
	try {
		if (signedIn) {
			window.localStorage.setItem(LAST_AUTH_HINT_KEY, "true");
		} else {
			window.localStorage.removeItem(LAST_AUTH_HINT_KEY);
		}
	} catch {
		// Storage may be unavailable in restricted browsing contexts.
	}
}

export type AuthContext = {
	isSignedIn: boolean;
	isSigningIn: boolean;
	userId: string;
	signIn: () => void;
	signOut: () => void;
	isReady: boolean;
	sessionExpired: boolean;
};

type GoogleAuthContextValue = AuthContext;

export const GoogleAuthContext = createContext<GoogleAuthContextValue | null>(
	null,
);

export function useGoogleAuth(): GoogleAuthContextValue {
	const context = useContext(GoogleAuthContext);
	if (!context) {
		throw new Error("useGoogleAuth must be used within GoogleAuthProvider");
	}
	return context;
}

type GoogleAuthProviderProps = {
	children: ReactNode;
};

/**
 * Provides Google OAuth state with optimistic UI hydration and background
 * verification.
 *
 * What: Initializes `isSignedIn` from the last confirmed session hint while
 * keeping `isReady` false until `gapi` and the OAuth token are verified.
 * Why: Prevents the logged-out landing page or full-page spinners from flashing
 * for returning users, while still ensuring Drive API calls wait for `isReady`.
 * How: Separates UI sign-in state (`isSignedIn`) from API readiness (`isReady`)
 * and clears cached user data + sets `sessionExpired` if background
 * verification reports the session is no longer active.
 */
export function GoogleAuthProvider({ children }: GoogleAuthProviderProps) {
	const [initialAuthHint] = useState(() => readLastAuthHint());
	const [isReady, setIsReady] = useState(false);
	const [isSignedIn, setIsSignedIn] = useState(initialAuthHint);
	const [isSigningIn, setIsSigningIn] = useState(!initialAuthHint);
	const [userId, setUserId] = useState("");
	const [sessionExpired, setSessionExpired] = useState(false);
	const wasOptimisticRef = useRef(initialAuthHint);

	const clearLocalSession = useCallback(() => {
		writeLastAuthHint(false);
		userInfoApi.clearCachedUserInfo();
		postSignInInit.resetPostSignInInit();
		gapiClient.applyTokenToGapiClient(null);
		clearPageContentCache();
		clearDriveBlobCache();
		queryClient.clear();
		resetAppStore();
	}, []);

	const updateSignInStatus = useCallback(
		async (signedIn: boolean) => {
			if (signedIn) {
				try {
					const authResponse = gapiClient
						.getGapiAuthInstance()
						.currentUser.get()
						.getAuthResponse();
					gapiClient.applyTokenToGapiClient(authResponse.access_token);
					const userInfo = await userInfoApi.fetchUserInfo(
						authResponse.access_token,
					);
					writeLastAuthHint(true);
					wasOptimisticRef.current = false;
					setSessionExpired(false);
					setIsSignedIn(true);
					setIsSigningIn(false);
					setUserId(userInfo.sub);
					setIsReady(true);
					await postSignInInit.runPostSignInInit();
				} catch (error) {
					console.error(error);
					if (wasOptimisticRef.current) {
						wasOptimisticRef.current = false;
						clearLocalSession();
						setSessionExpired(true);
					}
					setIsSignedIn(false);
					setIsSigningIn(false);
					setUserId("");
					setIsReady(true);
				}
				return;
			}

			if (wasOptimisticRef.current) {
				wasOptimisticRef.current = false;
				clearLocalSession();
				setSessionExpired(true);
			} else {
				writeLastAuthHint(false);
			}
			setIsSignedIn(false);
			setIsSigningIn(false);
			setUserId("");
			setIsReady(true);
		},
		[clearLocalSession],
	);

	useEffect(() => {
		let cancelled = false;

		async function initializeAuth() {
			// Keep background verification silent when rendering optimistically.
			if (!wasOptimisticRef.current) {
				setIsSigningIn(true);
			}

			try {
				await gapiClient.ensureGapiClient();
				const authInstance = gapiClient.getGapiAuthInstance();

				authInstance.isSignedIn.listen((signedIn) => {
					if (cancelled) {
						return;
					}
					void updateSignInStatus(signedIn);
				});

				if (cancelled) {
					return;
				}

				await updateSignInStatus(authInstance.isSignedIn.get());
				if (!cancelled) {
					setIsReady(true);
				}
			} catch (error) {
				if (!cancelled) {
					console.error(error);
					setIsSignedIn(false);
					setIsSigningIn(false);
					setUserId("");
					setIsReady(false);
				}
			}
		}

		void initializeAuth();

		return () => {
			cancelled = true;
		};
	}, [updateSignInStatus]);

	const signIn = useCallback(() => {
		setSessionExpired(false);
		setIsSigningIn(true);
		void gapiClient
			.ensureGapiClient()
			.then(() => gapiClient.getGapiAuthInstance().signIn())
			.catch(() => {
				setIsSigningIn(false);
			});
	}, []);

	const signOut = useCallback(() => {
		wasOptimisticRef.current = false;
		setSessionExpired(false);
		clearLocalSession();
		void gapiClient
			.ensureGapiClient()
			.then(() => gapiClient.getGapiAuthInstance().signOut())
			.catch((error) => {
				console.error(error);
			});
		setIsSignedIn(false);
		setIsSigningIn(false);
		setUserId("");
	}, [clearLocalSession]);

	const value = useMemo(
		() => ({
			signIn,
			signOut,
			isReady,
			isSignedIn,
			isSigningIn,
			userId,
			sessionExpired,
		}),
		[signIn, signOut, isReady, isSignedIn, isSigningIn, userId, sessionExpired],
	);

	return (
		<GoogleAuthContext.Provider value={value}>
			{children}
		</GoogleAuthContext.Provider>
	);
}
