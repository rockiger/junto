import { useNavigate } from "@tanstack/react-router";
import { Event } from "components/Tracking";
import { createFile, createNewWiki } from "db";
import { EMPTYVALUE, UNTITLEDFILE } from "lib/constants";
import { recordFeedbackEngagement } from "lib/feedbackPrompt";
import { useFileTree } from "lib/query/files-queries";
import { useCallback } from "react";
import { useAppStore } from "store/app-store";
import { getParentFolderId } from "../Sidebar-helper";

/**
 * Shared hook that creates a new subpage under an existing wiki page.
 *
 * What: Ensures a child folder exists for `pageId` in Google Drive, creates a
 * blank `.md` file inside it, tracks the `"Page Created"` activation event,
 * and navigates to the new page in edit mode.
 * Why: Centralizes page creation across the sidebar `+` button, desktop
 * `+ New` button, mobile FAB, and `c` keyboard shortcut so cache updates and
 * activation analytics fire once from a single path.
 * How: Uses `createNewWiki({ isWikiRoot: false })` on demand when a page has
 * no child folder yet, then calls `createFile` and navigates to `/page/:id?edit`.
 */
export function useWikiTreeAddChild() {
	const { data: initialFiles = [] } = useFileTree();
	const navigate = useNavigate();

	return useCallback(
		async (pageId: string, parentFolderId: string | null) => {
			useAppStore.setState({ isCreatingNewFile: true });
			let parentFolderIdOfNewFile: string | undefined =
				parentFolderId ?? undefined;
			try {
				if (!parentFolderIdOfNewFile) {
					const resolvedParentFolderId = getParentFolderId(
						pageId,
						initialFiles,
					);
					parentFolderIdOfNewFile = await createNewWiki({
						name: pageId,
						parentId: resolvedParentFolderId,
						isWikiRoot: false,
					});
					if (!parentFolderIdOfNewFile) {
						useAppStore.setState({ isCreatingNewFile: false });
						return;
					}
				}

				const newFileId = await createFile(
					UNTITLEDFILE,
					parentFolderIdOfNewFile,
					EMPTYVALUE,
				);
				if (!newFileId) {
					return;
				}
				Event("Activation", "Page Created");
				recordFeedbackEngagement();
				navigate({ href: `/page/${newFileId}?edit` });
			} catch (err) {
				useAppStore.setState({ isCreatingNewFile: false });
				console.log(err);
			}
		},
		[initialFiles, navigate],
	);
}
