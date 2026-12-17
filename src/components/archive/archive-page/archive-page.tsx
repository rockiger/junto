import { Navigate } from "@tanstack/react-router";
import { Spinner } from "components/gsuite-components/";
import { MobileSwipeTabs } from "components/gsuite-components/tabs";
import {
	Disclosure,
	DisclosureHeader,
	DisclosurePanel,
} from "components/gsuite-components/disclosure";
import FileList from "components/Home/FileList";
import type { SortBy } from "components/Home/FileList/fileList-component";
import { WikiList } from "components/wiki-list";
import { LOCALSTORAGE_NAME } from "lib/constants";
import { isArchived } from "lib/helper";
import { useGoogleAuth } from "lib/googleAuth";
import { useFileTree } from "lib/query/files-queries";
import { useIsDesktop } from "lib/hooks/useMediaQuery";
import FileDocumentIcon from "mdi-react/FileDocumentIcon";
import { useMemo, useState } from "react";
import type { IFile } from "types/app-state";

const localStorageKey = `${LOCALSTORAGE_NAME}-sortBy`;
const sortByLS = localStorage.getItem(localStorageKey);

function ArchivePage() {
	const { isSignedIn, isSigningIn } = useGoogleAuth();
	const { data: initialFiles = [] } = useFileTree();
	const isDesktop = useIsDesktop();
	const archivedFiles = useMemo(
		() => filterIsArchived(initialFiles),
		[initialFiles],
	);
	const [sortBy, setSortBy] = useState(
		sortByLS &&
			(sortByLS === "modifiedByMeTime" || sortByLS === "viewedByMeTime")
			? sortByLS
			: "modifiedByMeTime",
	);

	const setSortByAndLocalStorage = (nextSortBy: SortBy) => {
		setSortBy(nextSortBy);
		localStorage.setItem(localStorageKey, nextSortBy);
	};

	if (isSignedIn && !isSigningIn) {
		return (
			<>
				{!isDesktop && (
					<MobileSwipeTabs
						ariaLabel="Tabs"
						tabs={[
							{
								id: "pages",
								label: "Pages",
								panelClassName: "flex items-center justify-center",
								content: (
									<FileList
										emptyIcon={FileDocumentIcon}
										emptyMessage="Your archive is empty."
										emptySubline="The archive will show pages you archived"
										files={archivedFiles}
										locationLookupFiles={initialFiles}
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
									<WikiList
										files={archivedFiles}
										isDashboard={false}
										orderBy="date"
									/>
								),
							},
						]}
					/>
				)}
				{isDesktop && (
					<div className="flex flex-col gap-4 px-6 py-5">
						<Disclosure className="grow" defaultExpanded>
							<DisclosureHeader>Wikis</DisclosureHeader>
							<DisclosurePanel>
								<WikiList
									files={archivedFiles}
									isDashboard={false}
									orderBy="date"
								/>
							</DisclosurePanel>
						</Disclosure>
						<Disclosure className="grow" defaultExpanded>
							<DisclosureHeader>Notes</DisclosureHeader>
							<DisclosurePanel>
								<FileList
									emptyIcon={FileDocumentIcon}
									emptyMessage="Your archive is empty."
									emptySubline="The archive will show pages you archived"
									files={archivedFiles}
									locationLookupFiles={initialFiles}
									sortBy={"viewedByMeTime" as SortBy}
								/>
							</DisclosurePanel>
						</Disclosure>
					</div>
				)}
			</>
		);
	}

	if (!isSignedIn && isSigningIn) {
		return (
			<div style={{ marginTop: "2rem" }}>
				<Spinner />
			</div>
		);
	}

	return <Navigate to="/" replace />;
}

function filterIsArchived(files: IFile[]) {
	return files.filter((file) => isArchived(file));
}

export default ArchivePage;
export { ArchivePage };
