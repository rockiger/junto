import { useMemo } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	RouterProvider,
	createMemoryHistory,
	createRouter,
} from "@tanstack/react-router";
import type { AuthContext } from "lib/googleAuth/googleAuthProvider";
import { routeTree } from "./routeTree.gen";

const testAuthContext: AuthContext = {
	isSignedIn: true,
	isSigningIn: false,
	userId: "test-user",
	signIn: () => {},
	signOut: () => {},
	isReady: true,
	sessionExpired: false,
};

export function createTestRouter(initialPath: string) {
	const history = createMemoryHistory({
		initialEntries: [initialPath],
	});
	return createRouter({
		routeTree,
		history,
		trailingSlash: "preserve",
		context: { auth: testAuthContext },
	});
}

export function TestRouter({ initialPath = "/" }: { initialPath?: string }) {
	const queryClient = useMemo(
		() =>
			new QueryClient({
				defaultOptions: {
					queries: { retry: false },
				},
			}),
		[],
	);
	const router = useMemo(() => createTestRouter(initialPath), [initialPath]);
	return (
		<QueryClientProvider client={queryClient}>
			<RouterProvider router={router} context={{ auth: testAuthContext }} />
		</QueryClientProvider>
	);
}
