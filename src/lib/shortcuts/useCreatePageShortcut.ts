import { useLocation, useNavigate } from "@tanstack/react-router";
import { useWikiTreeAddChild } from "components/Sidebar/SidebarTree/useWikiTreeAddChild";
import {
	getPageId,
	getParentFolderIdOfNewFile,
	isPage,
} from "components/Sidebar/Sidebar-helper";
import { useFileTree } from "lib/query/files-queries";
import { useEffect } from "react";
import { useAppStore } from "store/app-store";
import {
	hasOpenOverlay,
	isEditableTarget,
	isPlainKey,
} from "./keyboard";

/**
 * `c` creates a subpage of the current page, or opens the new-wiki dialog
 * when no page is open. Same destination as the New button off a page, and
 * the same child-page path the sidebar uses on a page.
 */
export function useCreatePageShortcut() {
	const location = useLocation();
	const navigate = useNavigate();
	const addChild = useWikiTreeAddChild();
	const { data: files = [] } = useFileTree();
	const isCreatingNewFile = useAppStore((state) => state.isCreatingNewFile);

	useEffect(() => {
		function onKeyDown(event: KeyboardEvent) {
			if (!isPlainKey(event, "c")) return;
			if (isEditableTarget(event.target)) return;
			if (hasOpenOverlay() || isCreatingNewFile) return;

			event.preventDefault();
			event.stopPropagation();

			if (!isPage(location)) {
				if (location.pathname !== "/new") {
					void navigate({ to: "/new" });
				}
				return;
			}

			const pageId = getPageId(location);
			if (!files.some((file) => file.id === pageId)) return;
			const folderId = getParentFolderIdOfNewFile(pageId, files);
			void addChild(pageId, folderId || null);
		}

		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [addChild, files, isCreatingNewFile, location, navigate]);
}
