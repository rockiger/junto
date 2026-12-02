import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createMemoryHistory,
	createRootRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { resetAppStore } from "../../../store/app-store";
import { render, cleanup } from "@testing-library/react";

import FileList from "./fileList-container";

afterEach(cleanup);
const date1 = new Date();
const date2 = new Date();
date2.setDate(date2.getDate() - 3);
const date3 = new Date();
date3.setDate(date3.getDate() - 15);
const date4 = new Date();
date4.setDate(date4.getDate() - 50);
const date5 = new Date();
date5.setDate(date4.getDate() - 1);

const files = [
	{ id: "id1", name: "File 1", modifiedByMeTime: date1.toISOString() },
	{ id: "id2", name: "File 2", modifiedByMeTime: date2.toISOString() },
	{ id: "id3", name: "File 3", modifiedByMeTime: date3.toISOString() },
	{ id: "id4", name: "File 4", modifiedByMeTime: date4.toISOString() },
	{ id: "id5", name: "File 5", modifiedByMeTime: date5.toISOString() },
];

resetAppStore({
	isCreatingNewFile: false,
	rootFolderId: null,
	isFileListLoading: false,
	isSearchFieldActive: false,
	isSignedIn: false,
	isSigningIn: true,
	goToNewFile: false,
	redirect: false,
	searchTerm: "",
	searchValue: "", // The value in the searchfield
	files: [],
	initialFiles: [],
	isInitialFileListLoading: false,
	backgroundUpdate: false,
});

it("Text in in headline", async () => {
	const queryClient = new QueryClient({
		defaultOptions: { queries: { retry: false } },
	});
	const rootRoute = createRootRoute({
		component: () => <FileList files={files} title={"Your Work"} />,
	});
	const router = createRouter({
		routeTree: rootRoute,
		history: createMemoryHistory({ initialEntries: ["/"] }),
	});
	await router.load();

	const { findByText } = render(
		<QueryClientProvider client={queryClient}>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	);

	expect((await findByText(/Your Work/i)).textContent).toBe("Your Work");
});
