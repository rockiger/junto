import { RouterProvider } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { SearchUIProvider } from "components/app/header/search-ui-context";
import { AppGoogleAuthProvider, useGoogleAuth } from "lib/googleAuth";
import {
	queryClient,
	queryPersistDehydrateOptions,
	queryPersister,
} from "lib/query/query-client";
import { SnackbarProvider, useSnackbar } from "notistack";
import { lazy, Suspense, useEffect } from "react";
import { useAppStore } from "store/app-store";

import { router } from "router";

const LazyMigrationProgress = lazy(() =>
	import("components/MigrationProgress").then((module) => ({
		default: module.MigrationProgress,
	})),
);

/**
 * Mounts `MigrationProgress` lazily only while a legacy `.gwiki` migration is
 * actively running so `react-aria-components` `ProgressBar` stays out of `index`.
 */
function MigrationProgressGate() {
	const isMigrating = useAppStore((s) => Boolean(s.migration?.running));
	if (!isMigrating) {
		return null;
	}
	return (
		<Suspense fallback={null}>
			<LazyMigrationProgress />
		</Suspense>
	);
}

function InnerApp() {
	const auth = useGoogleAuth();
	const { enqueueSnackbar } = useSnackbar();

	useEffect(() => {
		void router.invalidate();
	}, [auth.isSignedIn, auth.isSigningIn, auth.isReady]);

	useEffect(() => {
		if (auth.sessionExpired) {
			enqueueSnackbar("Session expired. Please sign in again.", {
				variant: "info",
			});
		}
	}, [auth.sessionExpired, enqueueSnackbar]);

	return <RouterProvider router={router} context={{ auth }} />;
}

export default function App() {
	return (
		<div className="bg-surface-container">
			<PersistQueryClientProvider
				client={queryClient}
				persistOptions={{
					persister: queryPersister,
					dehydrateOptions: queryPersistDehydrateOptions,
				}}
			>
				<AppGoogleAuthProvider>
					<SearchUIProvider>
						<SnackbarProvider maxSnack={3}>
							<InnerApp />
							<MigrationProgressGate />
							{import.meta.env?.DEV ? (
								<TanStackRouterDevtools router={router} />
							) : null}
						</SnackbarProvider>
					</SearchUIProvider>
				</AppGoogleAuthProvider>
			</PersistQueryClientProvider>
		</div>
	);
}
