import { afterEach, describe, expect, it } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createMemoryHistory,
	createRootRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render } from "@testing-library/react";
import { resetAppStore } from "../../../store/app-store";
import Navbar from "./navbar";
import { SearchUIProvider } from "./search-ui-context";

afterEach(cleanup);

const baseGlobal = {
	isCreatingNewFile: false,
	rootFolderId: null,
	isFileListLoading: false,
	isSearchFieldActive: false,
	goToNewFile: false,
	redirect: false,
	searchTerm: "",
	searchValue: "",
	files: [],
	initialFiles: [],
	isInitialFileListLoading: false,
	backgroundUpdate: false,
	showSidebarOnMobile: false,
	isSignedIn: false,
	isSigningIn: false,
};

async function renderNavbar(isSignedIn) {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false } },
	});
	const rootRoute = createRootRoute({
		component: () => (
			<SearchUIProvider>
				<Navbar isSignedIn={isSignedIn} />
			</SearchUIProvider>
		),
	});
	const router = createRouter({
		routeTree: rootRoute,
		history: createMemoryHistory({ initialEntries: ["/"] }),
	});
	await router.load();

	return render(
		<QueryClientProvider client={queryClient}>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);
}

describe("Nav", () => {
	it("renders without crashing", async () => {
		resetAppStore({ ...baseGlobal });
		await renderNavbar(false);
	});

	it("has no searchbar if not signed in", async () => {
		resetAppStore({ ...baseGlobal, isSignedIn: false });
		const { queryByLabelText } = await renderNavbar(false);
		expect(queryByLabelText(/Search/i)).toBeNull();
	});

	it("has a searchbar if signed in", async () => {
		resetAppStore({
			...baseGlobal,
			isSignedIn: true,
			isInitialFileListLoading: false,
		});
		const { findByLabelText } = await renderNavbar(true);
		expect(await findByLabelText(/Search in Fulcrum/i)).toBeTruthy();
	});
});
