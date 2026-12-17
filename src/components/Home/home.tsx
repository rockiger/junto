import Spinner from "components/gsuite-components/spinner";
import { MobileSwipeTabs } from "components/gsuite-components/tabs";
import WikiList from "components/wiki-list";
import Search from "components/app/header/search";
import { useSearchUIActions } from "components/app/header/search-ui-context";
import { LOCALSTORAGE_NAME } from "lib/constants";
import { filterIsNotArchived } from "lib/helper/globalStateHelper";
import { useGoogleAuth } from "lib/googleAuth";
import { useFileTree } from "lib/query/files-queries";
import { navigateToSearch } from "lib/search/navigate-to-search";
import FileDocumentIcon from "mdi-react/FileDocumentIcon";
import { useIsDesktop } from "lib/hooks/useMediaQuery";
import { useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
	Disclosure,
	DisclosureHeader,
	DisclosurePanel,
} from "components/gsuite-components/disclosure";
import FeedbackPromptCard from "./FeedbackPromptCard";
import FileList from "./FileList";

const localStorageKey = `${LOCALSTORAGE_NAME}-sortBy`;
const sortByLS = localStorage.getItem(localStorageKey);

type SortBy = "modifiedByMeTime" | "viewedByMeTime" | "sharedWithMeTime";

function Home({ isCreatingNewFile }: { isCreatingNewFile: boolean }) {
	const { isSignedIn, isSigningIn } = useGoogleAuth();
	const { data: initialFiles = [] } = useFileTree();
	const isDesktop = useIsDesktop();
	const notArchivedFiles = useMemo(
		() => filterIsNotArchived(initialFiles),
		[initialFiles],
	);
	const [sortBy, setSortBy] = useState(
		sortByLS &&
			(sortByLS === "modifiedByMeTime" || sortByLS === "viewedByMeTime")
			? sortByLS
			: "modifiedByMeTime",
	);

	const navigate = useNavigate();
	const { getSearchValue, resetSearchUI, setIsSearchFieldActive } =
		useSearchUIActions();

	const setSortByAndLocalStorage = (nextSortBy: SortBy) => {
		setSortBy(nextSortBy);
		localStorage.setItem(localStorageKey, nextSortBy);
	};

	const submit = () => {
		navigateToSearch(navigate, getSearchValue());
		setIsSearchFieldActive(false);
	};

	if (isSignedIn && !isSigningIn && !isCreatingNewFile) {
		return (
			<>
				<div className="dashboard-inline-search hidden lg:flex lg:justify-center">
					<Search slot="inline" clearSearch={resetSearchUI} submit={submit} />
				</div>
				{!isDesktop && (
					<MobileSwipeTabs
						ariaLabel="Tabs"
						between={<FeedbackPromptCard className="mx-2 my-4" />}
						tabs={[
							{
								id: "pages",
								label: "Pages",
								panelClassName: "flex items-center justify-center",
								content: (
									<FileList
										emptyIcon={FileDocumentIcon}
										emptyMessage="No pages here yet."
										emptySubline="Open My Wiki in the Wikis tab to start writing, or tap + to create a wiki."
										files={notArchivedFiles}
										sortBy={sortBy as SortBy}
										setSortBy={setSortByAndLocalStorage}
									/>
								),
							},
							{
								id: "wikis",
								label: "Wikis",
								panelClassName: "flex items-center justify-center",
								content: (
									<WikiList files={notArchivedFiles} isDashboard orderBy="date" />
								),
							},
						]}
					/>
				)}
				{isDesktop && (
					<div className="flex flex-col gap-4 pb-4 px-6 pt-20">
						<FeedbackPromptCard className="pb-4 -translate-y-6" />
						<Disclosure className="grow" defaultExpanded>
							<DisclosureHeader>Wikis</DisclosureHeader>
							<DisclosurePanel>
								<WikiList files={notArchivedFiles} isDashboard orderBy="date" />
							</DisclosurePanel>
						</Disclosure>
						<Disclosure className="grow" defaultExpanded>
							<DisclosureHeader>Notes</DisclosureHeader>
							<DisclosurePanel>
								<FileList
									emptyIcon={FileDocumentIcon}
									emptyMessage="No pages here yet."
									emptySubline="Open My Wiki above to start writing, or click + New to create a wiki."
									files={notArchivedFiles}
									sortBy={"viewedByMeTime" as SortBy}
								/>
							</DisclosurePanel>
						</Disclosure>
					</div>
				)}
			</>
		);
	}

	return (
		<div style={{ marginTop: "2rem" }}>
			<Spinner />
		</div>
	);
}

export default Home;
