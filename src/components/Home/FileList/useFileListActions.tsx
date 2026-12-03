import {
	Alert,
	emptyAlert as initialAlert,
} from "components/gsuite-components/alert";
import { moveFile, updateMetadata } from "lib/gdrive";
import { getAccessToken } from "lib/googleAuth";
import { hasChildren, isArchived, isWikiRootFile } from "lib/helper";
import { patchFileCaches } from "lib/query/files-cache";
import { useFileTree } from "lib/query/files-queries";
import { queryClient } from "lib/query/query-client";
import { useSnackbar } from "notistack";
import { type ReactNode, useState } from "react";
import type { IFile } from "types/app-state";

interface AlertState {
	buttonText: string;
	content: ReactNode;
	isOpen: boolean;
	onOk: () => void;
	title: string;
}

interface GapiDriveShare {
	load: (api: string, callback: () => void) => void;
	drive?: {
		share?: {
			ShareClient: new () => {
				setOAuthToken: (token: string) => void;
				setItemIds: (ids: string[]) => void;
				showSettingsDialog: () => void;
			};
		};
	};
}

export interface FileListActions {
	archiveAlert: ReactNode;
	shareFile: (file: IFile) => void;
	toggleArchive: (file: IFile) => void;
	toggleStar: (file: IFile) => Promise<void>;
}

/**
 * Opens the native Google Drive share dialog for a single file on demand.
 *
 * What: Loads the `drive-share` gapi module and opens `ShareClient.showSettingsDialog()`.
 * Why: Unlike `useShareMenuItem` (which overwrites a single global `window.share` on mount),
 * list views contain many rows and must bind the `ShareClient` to the clicked file at action time.
 * How: Reads `window.gapi`, loads `"drive-share"`, authenticates with `getAccessToken()`,
 * sets `fileId`, and shows the dialog.
 */
export function openDriveShareDialog(fileId: string): void {
	const gapi = (window as unknown as { gapi?: GapiDriveShare }).gapi;
	if (!gapi?.load) {
		console.error("Google API client (gapi) is not loaded");
		return;
	}

	gapi.load("drive-share", () => {
		try {
			const oauthToken = getAccessToken();
			if (!oauthToken) {
				throw new Error("No Google access token available");
			}
			const ShareClient = gapi.drive?.share?.ShareClient;
			if (!ShareClient) {
				throw new Error("Google Drive ShareClient is not available");
			}
			const shareClient = new ShareClient();
			shareClient.setOAuthToken(oauthToken);
			shareClient.setItemIds([fileId]);
			shareClient.showSettingsDialog();
		} catch (error) {
			console.error(error);
		}
	});
}

/**
 * Provides page actions (star, archive/restore, share) for wiki page lists.
 *
 * What: Exposes `toggleStar`, `toggleArchive`, `shareFile`, and a single shared `archiveAlert`
 * modal for confirmation prompts.
 * Why: Centralizes list-row actions so Overview, Starred, Shared, Archive, and Search Results
 * behave identically without mounting per-row modals or colliding global share clients.
 * How: Optimistically patches TanStack Query caches via `patchFileCaches`, syncs changes to
 * Google Drive (`updateMetadata` / `moveFile`), and opens the Drive share dialog on demand.
 */
export function useFileListActions(): FileListActions {
	const { data: initialFiles = [] } = useFileTree();
	const { enqueueSnackbar } = useSnackbar();
	const [alert, setAlert] = useState<AlertState>(initialAlert);

	function closeAlert(): void {
		setAlert(initialAlert);
	}

	/**
	 * Toggles the starred state of a wiki page in both local caches and Google Drive.
	 */
	async function toggleStar(file: IFile): Promise<void> {
		const nextStarred = !file.starred;
		patchFileCaches(queryClient, { starred: nextStarred }, file.id);
		await updateMetadata(file.id, { starred: nextStarred });
	}

	/**
	 * Archives a single page without moving child pages.
	 */
	async function archivePageWithoutChildren(archiveFile: IFile): Promise<void> {
		const newProperties = { ...archiveFile.properties, isArchived: "true" };
		patchFileCaches(queryClient, { properties: newProperties }, archiveFile.id);
		await updateMetadata(archiveFile.id, { properties: newProperties });
		enqueueSnackbar("Page archived.", { autoHideDuration: 5000 });
	}

	/**
	 * Moves direct child pages one level up before archiving the parent page.
	 */
	async function archivePageWithChildren(archiveFile: IFile): Promise<void> {
		const newParentFolderId = archiveFile.parents?.[0] ?? null;
		if (!newParentFolderId) return;

		const folder = initialFiles.find((f) => f.name === archiveFile.id);
		if (!folder) return;

		const children = initialFiles.filter((f) =>
			f.parents?.includes(folder.id),
		);
		for (const child of children) {
			patchFileCaches(queryClient, { parents: [newParentFolderId] }, child.id);
		}
		await Promise.all(
			children.map((child) => {
				const currentParentFolder = child.parents?.[0] ?? null;
				return currentParentFolder
					? moveFile(child.id, currentParentFolder, newParentFolderId)
					: Promise.resolve();
			}),
		);

		await archivePageWithoutChildren(archiveFile);
	}

	/**
	 * Restores an archived wiki page in both local caches and Google Drive.
	 */
	async function restorePage(archiveFile: IFile): Promise<void> {
		const newProperties = { ...archiveFile.properties, isArchived: false };
		patchFileCaches(queryClient, { properties: newProperties }, archiveFile.id);
		await updateMetadata(archiveFile.id, { properties: newProperties });
		enqueueSnackbar("Page restored.", { autoHideDuration: 5000 });
	}

	/**
	 * Starts the archive or restore flow for a page, showing a confirmation dialog when needed.
	 */
	function toggleArchive(file: IFile): void {
		if (isArchived(file)) {
			if (isWikiRootFile(file)) {
				setAlert({
					buttonText: "Restore wiki",
					content:
						"Do you want to restore this wiki? All pages in this wiki will be restored, unless they were archived seperately.",
					isOpen: true,
					onOk: () => {
						void restorePage(file);
						closeAlert();
					},
					title: "Restore whole wiki?",
				});
			} else {
				void restorePage(file);
			}
			return;
		}

		if (isWikiRootFile(file)) {
			setAlert({
				buttonText: "Archive wiki",
				content: (
					<>
						<p>
							Do you want to archive this wiki? All pages in this wiki will be
							archived.
						</p>
						<p>
							Archiving this wiki will remove it from the site navigation, to
							clear up the navigation and make it easier to find relevant
							content.
						</p>
						<p>
							If you need the content from this space at later time, you can
							restore the space anytime.
						</p>
					</>
				),
				isOpen: true,
				onOk: () => {
					void archivePageWithoutChildren(file);
					closeAlert();
				},
				title: "Archive whole wiki?",
			});
		} else if (hasChildren(file.id, initialFiles)) {
			setAlert({
				buttonText: "Archive page",
				content:
					"All pages below this page will move one step up in the page hierachy. They will not be archived. This movement of children can not be undone.",
				isOpen: true,
				onOk: () => {
					void archivePageWithChildren(file);
					closeAlert();
				},
				title: "Archive page with children?",
			});
		} else {
			void archivePageWithoutChildren(file);
		}
	}

	function shareFile(file: IFile): void {
		openDriveShareDialog(file.id);
	}

	const archiveAlert = alert.isOpen ? (
		<Alert
			isOpen={alert.isOpen}
			maxWidth="sm"
			okLabel={alert.buttonText}
			onClose={closeAlert}
			onOk={alert.onOk}
			title={alert.title}
		>
			{alert.content}
		</Alert>
	) : null;

	return {
		archiveAlert,
		shareFile,
		toggleArchive,
		toggleStar,
	};
}
