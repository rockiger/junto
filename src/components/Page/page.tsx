import {
	Navigate,
	useLocation,
	useNavigate,
	useParams,
	useRouter,
} from "@tanstack/react-router";
import Editor from "components/Editor";
import { FlexInput } from "components/FlexInput";
import IconButton from "components/gsuite-components/icon-button";
import Spinner from "components/gsuite-components/spinner";
import { Tooltip } from "components/gsuite-components/tooltip";
import { BreadcrumbsBar } from "components/Page/Breadcrumbs";
import { OVERVIEW_NAME, UNTITLEDFILE, UNTITLEDNAME } from "lib/constants";
import {
	downloadFile,
	getFileDescription,
	refreshSession,
	renameFile as renameFileInGdrive,
	updateMetadata,
} from "lib/gdrive";
import { useGoogleAuth } from "lib/googleAuth";
import { getFileNameFromTitle, getTitleFromFile } from "lib/helper";
import { useIsDesktop } from "lib/hooks/useMediaQuery";
import { getPageById, putPage } from "lib/localDB";
import {
	downloadAndCachePageContent,
	getCachedPageContent,
	hasDriveFilesClient,
	isPageCacheFresh,
	setCachedPageContent,
} from "lib/pageContentCache";
import { getFileTree, patchFileCaches } from "lib/query/files-cache";
import { useFileTree, useRootFolderId } from "lib/query/files-queries";
import { queryClient } from "lib/query/query-client";
import { resolveRemoteUpdate } from "lib/remotePageUpdate";
import ArrowLeftIcon from "mdi-react/ArrowLeftIcon";
import InformationOutlineIcon from "mdi-react/InformationOutlineIcon";
import LockOutlineIcon from "mdi-react/LockOutlineIcon";
import type { ChangeEvent, KeyboardEvent } from "react";
import {
	startTransition,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { Button as AriaButton } from "react-aria-components";
import { setAppState } from "store/app-store";
import type { IFile } from "types/app-state";

// biome-ignore lint/suspicious/noExplicitAny: `Editor` is a JS `forwardRef` without exported props
const EditorWithFileProps = Editor as any;
// biome-ignore lint/suspicious/noExplicitAny: `FlexInput` is a JS `forwardRef` without exported props
const FlexInputField = FlexInput as any;

type PageProps = {
	isCreatingNewFile: boolean;
	setGoToNewFile: (v: boolean) => void;
};

type LoadedPageState = {
	canEdit: boolean;
	content: string;
	fileId: string;
	fileName: string;
	pageHead: string;
};

type PendingRemoteUpdate = {
	content: string;
	fileId: string;
	modifiedTime: string;
};

/**
 * Checks whether the current URL search string requests immediate edit mode (`?edit`).
 */
function hasEditQueryParam(searchStr: string): boolean {
	return (
		searchStr === "?edit" ||
		(searchStr.startsWith("?") &&
			new URLSearchParams(searchStr.slice(1)).has("edit"))
	);
}

/**
 * Wiki page view combining immediate header/breadcrumb rendering, RAM/`localDB`
 * caching with stale-while-revalidate refresh, and Lexical editor hosting.
 *
 * What: Loads metadata and Markdown content for `/page/$id`, tracks remote
 * updates on tab refocus, and coordinates title renaming and `viewedByMeTime`.
 * Why: Renders cached or prefetched pages in 0 ms without waiting for the full
 * Google Drive file tree, eliminates duplicate parallel downloads on navigation,
 * and shows title/breadcrumbs immediately while fresh content downloads.
 * How: Reads synchronous RAM cache + `useFileTree()` metadata on render, runs a
 * single race-safe `useEffect` per `(isSignedIn, fileId)` with deduplicated
 * downloads via `pageContentCache`, and gates entering edit mode on any
 * in-flight background revalidation so stale content is never edited.
 */
export default function Page({
	isCreatingNewFile,
	setGoToNewFile: _setGoToNewFile,
}: PageProps) {
	const { isSignedIn, isSigningIn, isReady } = useGoogleAuth();
	const navigate = useNavigate();
	const router = useRouter();
	const params = useParams({ from: "/_app/page/$id" });
	const { searchStr } = useLocation();
	const { data: initialFiles = [] } = useFileTree();
	const rootFolderId = useRootFolderId();

	const fileId = params.id;
	const wantsEditMode = hasEditQueryParam(searchStr);

	const [, setEditorDeltaState] = useState<Record<string, unknown>>({});
	const [loadedPage, setLoadedPage] = useState<LoadedPageState | null>(null);
	const [titleDraft, setTitleDraft] = useState<{
		fileId: string;
		value: string;
	} | null>(null);
	const [contentReloadKey, setContentReloadKey] = useState(0);
	const [revalidatingFileId, setRevalidatingFileId] = useState<string | null>(
		null,
	);
	const [reloadTrigger, setReloadTrigger] = useState(0);

	const knownRemoteModifiedTimeRef = useRef("");
	const pendingRemoteUpdateRef = useRef<PendingRemoteUpdate | null>(null);
	const pendingRefreshRef = useRef<{
		fileId: string;
		promise: Promise<void>;
	} | null>(null);
	const lastMarkedViewedIdRef = useRef<string | null>(null);
	const prevScrolledFileIdRef = useRef<string | null>(null);

	const editorRef = useRef<{ focus?: () => boolean } | null>(null);
	const inputRef = useRef<HTMLInputElement | null>(null);

	const isMobile = !useIsDesktop();

	const fileMetaFromTree = initialFiles.find((el: IFile) => el.id === fileId);
	const cachedInRam = getCachedPageContent(fileId);
	const hasSyncRamContent = Boolean(
		fileMetaFromTree &&
		cachedInRam &&
		(isPageCacheFresh(cachedInRam, fileMetaFromTree.modifiedTime ?? "") ||
			!wantsEditMode),
	);

	const activeLoadedPage =
		loadedPage?.fileId === fileId ? loadedPage : null;

	const fileLoaded = activeLoadedPage !== null || hasSyncRamContent;
	const hasHeaderMetadata = fileLoaded || Boolean(fileMetaFromTree);
	const canEdit =
		activeLoadedPage?.canEdit ??
		Boolean(fileMetaFromTree?.capabilities?.canEdit);
	const fileName =
		activeLoadedPage?.fileName ?? fileMetaFromTree?.name ?? UNTITLEDFILE;
	const basePageHead = fileMetaFromTree
		? getTitleFromFile(fileMetaFromTree)
		: (activeLoadedPage?.pageHead ?? UNTITLEDNAME);
	const pageHead =
		titleDraft?.fileId === fileId ? titleDraft.value : basePageHead;
	const isMyWiki =
		fileName === OVERVIEW_NAME &&
		Boolean(
			(rootFolderId && fileMetaFromTree?.parents?.includes(rootFolderId)) ||
			!fileMetaFromTree?.properties?.pageName,
		);
	const initialContent =
		activeLoadedPage?.content ??
		(hasSyncRamContent ? cachedInRam?.content : undefined);

	const onBack = () => {
		if (router.history.canGoBack()) {
			router.history.back();
		} else {
			void navigate({ to: "/home" });
		}
	};

	const setEditorDelta = useCallback((delta: Record<string, unknown>) => {
		setEditorDeltaState(delta);
	}, []);

	/**
	 * Downloads a file from Google Drive and preserves existing session-refresh
	 * and not-found error handling.
	 */
	const downloadFileContent = useCallback(
		async (driveFileId: string) => {
			try {
				const fileContent = await downloadFile(driveFileId);
				return fileContent as string | undefined;
			} catch (err: unknown) {
				console.log({ err });
				const rawBody =
					err &&
						typeof err === "object" &&
						"body" in err &&
						typeof (err as { body: string }).body === "string"
						? (err as { body: string }).body
						: "{}";
				let error: { message?: string } = {};
				try {
					const body = JSON.parse(rawBody) as {
						error?: { message?: string };
					};
					error = body.error ?? {};
				} catch {
					error = {};
				}
				if (error.message === "Invalid Credentials") {
					try {
						await refreshSession();
						setReloadTrigger((count) => count + 1);
					} catch (e) {
						alert(`Couldn't refresh session:`);
						console.log({ err: e });
					}
				} else {
					alert(`Couldn't find file`);
					console.log({ error });
					void navigate({ to: "/home" });
				}
				return undefined;
			}
		},
		[navigate],
	);

	/**
	 * Awaits an in-flight stale-while-revalidate download before allowing the user
	 * to enter edit mode on a cached read-only preview.
	 */
	const ensureFreshBeforeEdit = useCallback(async () => {
		const pending = pendingRefreshRef.current;
		if (pending && pending.fileId === fileId) {
			await pending.promise;
		}
	}, [fileId]);

	const checkRemoteUpdate = useCallback(async () => {
		if (!fileId || !hasDriveFilesClient()) return false;

		const fileDescription = (await getFileDescription(fileId)) as
			| IFile
			| undefined;
		const remoteModified = fileDescription?.modifiedTime ?? "";

		if (
			!remoteModified ||
			remoteModified <= knownRemoteModifiedTimeRef.current
		) {
			return false;
		}

		let remoteContent: string;
		try {
			remoteContent = String((await downloadFile(fileId)) ?? "");
		} catch {
			return false;
		}

		const localPage = await getPageById(fileId);
		const result = resolveRemoteUpdate({
			knownModifiedTime: knownRemoteModifiedTimeRef.current,
			remoteModifiedTime: remoteModified,
			knownContent: localPage?.content ?? "",
			remoteContent,
		});
		knownRemoteModifiedTimeRef.current = result.knownModifiedTime;

		if (result.hasUpdate) {
			pendingRemoteUpdateRef.current = {
				fileId,
				content: remoteContent,
				modifiedTime: remoteModified,
			};
		} else {
			pendingRemoteUpdateRef.current = null;
			// Persist the bumped Drive modifiedTime when content is unchanged (e.g.
			// after a viewedByMeTime write) so future revisits remain a fresh cache hit.
			const unchangedPage = {
				id: fileId,
				content: remoteContent,
				editedTime: remoteModified,
				modifiedTime: remoteModified,
			};
			setCachedPageContent(unchangedPage);
			await putPage(unchangedPage);
		}

		return result.hasUpdate;
	}, [fileId]);

	const reloadFromRemote = useCallback(async () => {
		if (!fileId) return false;

		let fileContent: string | undefined;
		let remoteModified = "";

		const pending = pendingRemoteUpdateRef.current;
		if (pending && pending.fileId === fileId) {
			pendingRemoteUpdateRef.current = null;
			fileContent = pending.content;
			remoteModified = pending.modifiedTime;
		} else {
			fileContent = await downloadFileContent(fileId);
			if (fileContent === undefined) return false;

			const fileDescription = (await getFileDescription(fileId)) as IFile;
			remoteModified = fileDescription?.modifiedTime ?? "";
		}

		const nextPage = {
			id: fileId,
			content: fileContent,
			editedTime: remoteModified,
			modifiedTime: remoteModified,
		};
		setCachedPageContent(nextPage);
		await putPage(nextPage);

		knownRemoteModifiedTimeRef.current = remoteModified;
		setLoadedPage((prev) =>
			prev && prev.fileId === fileId
				? { ...prev, content: fileContent ?? "" }
				: prev,
		);
		setContentReloadKey((key) => key + 1);

		return true;
	}, [downloadFileContent, fileId]);

	useEffect(() => {
		setAppState({ goToNewFile: false });
	}, [fileId]);

	useEffect(() => {
		document.title = `${pageHead} – Fulcrum.wiki`;
	}, [pageHead]);

	// Single race-safe page loader: resolves RAM -> localDB -> Drive without waiting
	// for the full file tree and deduplicates concurrent hover-prefetch downloads.
	useEffect(() => {
		if (!isSignedIn || !fileId) {
			return;
		}

		let cancelled = false;
		pendingRemoteUpdateRef.current = null;
		setContentReloadKey(0);

		if (
			prevScrolledFileIdRef.current !== null &&
			prevScrolledFileIdRef.current !== fileId
		) {
			document.getElementById("main-content")?.scrollTo({ top: 0 });
			window.scrollTo({ top: 0 });
		}
		prevScrolledFileIdRef.current = fileId;

		const loadPage = async () => {
			const treeFiles = getFileTree(queryClient);
			let fileDescription = treeFiles.find((el: IFile) => el.id === fileId);

			// Guard test / cold-boot / optimistic-auth environments before gapi.client.drive is ready.
			if (!fileDescription && (!isReady || !hasDriveFilesClient())) {
				return;
			}

			// Fast path: already warm & fresh in RAM (e.g. hover prefetch or recent page).
			const ramEntry = getCachedPageContent(fileId);
			if (
				fileDescription &&
				isPageCacheFresh(ramEntry, fileDescription.modifiedTime ?? "")
			) {
				const remoteModified = fileDescription.modifiedTime ?? "";
				knownRemoteModifiedTimeRef.current = remoteModified;
				setLoadedPage({
					fileId,
					content: ramEntry.content,
					fileName: fileDescription.name,
					pageHead: getTitleFromFile(fileDescription),
					canEdit: Boolean(fileDescription.capabilities?.canEdit),
				});
				return;
			}

			// Read localDB in parallel with single-file Drive metadata lookup (if not in tree).
			const localPagePromise = getPageById(fileId);
			const descriptionPromise = fileDescription
				? Promise.resolve(fileDescription)
				: (getFileDescription(fileId) as Promise<IFile | undefined>);

			const [localPage, resolvedDescription] = await Promise.all([
				localPagePromise,
				descriptionPromise,
			]);
			if (cancelled) return;

			fileDescription = resolvedDescription;
			if (!fileDescription || !fileDescription.id) {
				void navigate({ to: "/home" });
				return;
			}

			const nextPageHead = getTitleFromFile(fileDescription);
			const nextCanEdit = Boolean(fileDescription.capabilities?.canEdit);
			const nextFileName = fileDescription.name;
			const remoteModified = fileDescription.modifiedTime ?? "";

			const bestCached =
				ramEntry && (!localPage || ramEntry.editedTime >= localPage.editedTime)
					? ramEntry
					: localPage;

			if (bestCached && bestCached.editedTime >= remoteModified) {
				setCachedPageContent(bestCached);
				knownRemoteModifiedTimeRef.current = remoteModified;
				setLoadedPage({
					fileId,
					content: bestCached.content,
					fileName: nextFileName,
					pageHead: nextPageHead,
					canEdit: nextCanEdit,
				});
				return;
			}

			// Stale-while-revalidate: render cached read-only content immediately and
			// refresh from Google Drive in the background.
			// Read `?edit` from the router snapshot instead of closing over
			// `wantsEditMode` so clearing `?edit` on save does not re-trigger loadPage.
			const initialWantsEditMode = hasEditQueryParam(
				router.state.location.searchStr,
			);
			if (bestCached && !initialWantsEditMode) {
				setCachedPageContent(bestCached);
				knownRemoteModifiedTimeRef.current = bestCached.editedTime;
				setLoadedPage({
					fileId,
					content: bestCached.content,
					fileName: nextFileName,
					pageHead: nextPageHead,
					canEdit: nextCanEdit,
				});
				if (!isReady) {
					return;
				}
				setRevalidatingFileId(fileId);

				const refreshPromise = (async () => {
					const freshContent = await downloadAndCachePageContent(
						fileId,
						remoteModified,
						{ fetcher: downloadFileContent },
					);
					if (cancelled) return;

					knownRemoteModifiedTimeRef.current = remoteModified;
					if (
						freshContent !== undefined &&
						freshContent !== bestCached.content
					) {
						setLoadedPage({
							fileId,
							content: freshContent,
							fileName: nextFileName,
							pageHead: nextPageHead,
							canEdit: nextCanEdit,
						});
						setContentReloadKey((key) => key + 1);
					}
				})().finally(() => {
					if (pendingRefreshRef.current?.promise === refreshPromise) {
						pendingRefreshRef.current = null;
					}
					if (!cancelled) {
						setRevalidatingFileId((current) =>
							current === fileId ? null : current,
						);
					}
				});

				pendingRefreshRef.current = { fileId, promise: refreshPromise };
				await refreshPromise;
				return;
			}

			// Cache miss (or ?edit with stale cache): download before mounting editor.
			if (!isReady) {
				return;
			}
			const downloadedContent = await downloadAndCachePageContent(
				fileId,
				remoteModified,
				{ fetcher: downloadFileContent },
			);
			if (cancelled) return;

			if (downloadedContent === undefined) {
				return;
			}

			knownRemoteModifiedTimeRef.current = remoteModified;
			setLoadedPage({
				fileId,
				content: downloadedContent,
				fileName: nextFileName,
				pageHead: nextPageHead,
				canEdit: nextCanEdit,
			});
		};

		void loadPage();

		return () => {
			cancelled = true;
		};
	}, [
		downloadFileContent,
		fileId,
		isReady,
		isSignedIn,
		navigate,
		reloadTrigger,
		router,
	]);

	// Defer viewedByMeTime cache patching until after the initial page paint so
	// tree/sidebar re-renders do not compete with mounting Lexical.
	useEffect(() => {
		if (!isSignedIn || !isReady || !fileId || !hasDriveFilesClient()) {
			return;
		}
		if (lastMarkedViewedIdRef.current === fileId) {
			return;
		}

		const timer = setTimeout(() => {
			lastMarkedViewedIdRef.current = fileId;
			const now = new Date().toISOString();
			const change = {
				viewedByMe: true,
				viewedByMeTime: now,
			};
			startTransition(() => {
				patchFileCaches(queryClient, change, fileId);
			});
			void Promise.resolve(
				updateMetadata(fileId, { viewedByMeTime: now }),
			).catch(() => {
				// Non-critical metadata update; ignore background failures.
			});
		}, 0);

		return () => {
			clearTimeout(timer);
		};
	}, [fileId, isReady, isSignedIn]);

	const renameFile = async (id: string, name: string) => {
		const change = { name };

		setLoadedPage((prev) =>
			prev && prev.fileId === id
				? { ...prev, fileName: name, pageHead: getTitleFromFile({ name }) }
				: prev,
		);
		setTitleDraft(null);
		patchFileCaches(queryClient, change, id);
		await renameFileInGdrive(id, name);
	};

	const onBlurInput = async () => {
		let nextHead = pageHead;
		if (!nextHead) {
			nextHead = "Untitled page";
			setTitleDraft({ fileId, value: nextHead });
		}

		const nextFileName = getFileNameFromTitle(nextHead);
		if (fileName !== nextFileName) {
			await renameFile(fileId, nextFileName);
		}
	};

	const onChangeInput = (ev: ChangeEvent<HTMLInputElement>) => {
		setTitleDraft({ fileId, value: ev.target.value });
	};

	/**
	 * Handles keyboard navigation out of the page title input (`input#editorInput`).
	 *
	 * What: Moves focus to the start of the editor on plain `ArrowDown` (when in
	 * edit mode) and `Tab`, and stops key events from bubbling to page shortcuts.
	 * Why: Provides direct keyboard flow from the page title into the editor body
	 * without interfering with modified selection chords or read-only mode.
	 * How: Calls `editorRef.current?.focus?.()` and only prevents default on
	 * `ArrowDown` when the editor actually accepted focus.
	 */
	const onKeyDownInput = (ev: KeyboardEvent<HTMLInputElement>) => {
		switch (ev.key) {
			case `ArrowDown`:
				if (ev.shiftKey || ev.altKey || ev.ctrlKey || ev.metaKey) break;
				if (editorRef.current?.focus?.()) {
					ev.preventDefault();
				}
				break;

			case `Tab`:
				ev.preventDefault();
				editorRef.current?.focus?.();
				break;

			default:
				break;
		}

		ev.stopPropagation();
	};

	const editor = (
		<EditorWithFileProps
			beforeEnterEdit={
				revalidatingFileId === fileId ? ensureFreshBeforeEdit : undefined
			}
			canEdit={canEdit}
			checkRemoteUpdate={checkRemoteUpdate}
			contentReloadKey={contentReloadKey}
			fileId={fileId}
			fileLoaded={fileLoaded}
			fileName={fileName}
			initialValue={initialContent ?? ""}
			inputRef={inputRef}
			key={fileId}
			knownRemoteModifiedTimeRef={knownRemoteModifiedTimeRef}
			onReloadFromRemote={reloadFromRemote}
			ref={editorRef}
			setEditorDelta={setEditorDelta}
		/>
	);

	if (isSignedIn && params.id && !isCreatingNewFile) {
		return (
			<>
				<header
					className={`flex h-14 min-w-0 shrink-0 items-center gap-2 bg-surface-container pl-2 md:pl-3 lg:bg-white lg:sticky lg:top-0 lg:z-10 ${canEdit ? "pr-[136px] lg:pr-[160px]" : "pr-14 lg:pr-[72px]"
						}`}
				>
					<IconButton
						className="shrink-0 lg:hidden!"
						ariaLabel="Back"
						onClick={onBack}
					>
						<ArrowLeftIcon aria-hidden />
					</IconButton>
					{hasHeaderMetadata && (
						<h1 className="flex min-w-0 flex-1 items-center text-2xl font-semibold">
							{canEdit &&
								(fileName === OVERVIEW_NAME ? (
									<div className="flex items-center gap-1.5 px-1.5 py-4 font-normal text-xl leading-none text-text-muted">
										<span>{pageHead}</span>
										<Tooltip
											content={
												isMyWiki
													? "My Wiki is a special wiki that is unigque to every user. It cannot be renamed."
													: "To rename this wiki, open the page menu (⋮) and select Rename wiki."
											}
											delay={200}
										>
											<AriaButton
												aria-label={
													isMyWiki
														? "Protected wiki info"
														: "How to rename this wiki"
												}
												className="inline-flex cursor-help items-center justify-center rounded-full p-0.5 text-text-muted outline-none transition-colors hover:text-fg-default data-focus-visible:shadow-focus"
											>
												{isMyWiki ? (
													<LockOutlineIcon aria-hidden size=".75em" />
												) : (
													<InformationOutlineIcon aria-hidden size=".75em" />
												)}
											</AriaButton>
										</Tooltip>
									</div>
								) : isMobile ? (
									<FlexInputField
										id="editorInput"
										className="translate-y-0.5"
										onBlur={onBlurInput}
										value={pageHead !== "Untitled page" ? pageHead : ""}
										placeholder="Untitled page"
										ref={inputRef}
										onKeyDown={onKeyDownInput}
										onChange={onChangeInput}
									/>
								) : (
									<BreadcrumbsBar fileId={fileId}>
										<FlexInputField
											id="editorInput"
											className="border border-transparent translate-y-0.5 text-xl text-text-muted hover:border-edge-strong"
											onBlur={onBlurInput}
											value={pageHead !== "Untitled page" ? pageHead : ""}
											placeholder="Untitled page"
											ref={inputRef}
											onKeyDown={onKeyDownInput}
											onChange={onChangeInput}
										/>
									</BreadcrumbsBar>
								))}
							{!canEdit && (
								<div
									style={{
										color: "grey",
										paddingLeft: ".5rem",
									}}
								>
									{pageHead}
									<div
										id="Readonly-Chip"
										className="bg-surface font-normal inline text-xs text-text-default px-2 py-1 rounded-full"
									>
										Readonly
									</div>
								</div>
							)}
						</h1>
					)}
				</header>
				<div className="page bg-white flex min-h-0 min-w-0 flex-1 flex-col">
					<div className="editorContainer max-w-full prose prose-stone">
						{fileLoaded && editor}
						{!fileLoaded && <Spinner />}
					</div>
					<style>{`
                        .page {
                            display: flex;
                            flex-direction: column;
                            flex: 1;
                            min-height: 0;
                            min-width: 0;
                        }
                        .editorContainer {
                            flex: 1;
                            min-height: 0;
                            display: flex;
                            flex-direction: column;
                            width: 100%;
                        }
                        .editorHeader {
                            border-bottom: 1px solid #d5d5d5;
                            font-size: 1.5rem;
                            font-weight: 400;
                            margin: 0;
                            padding: 0 0.5rem;
                        }                       
                    `}</style>
				</div>
			</>
		);
	} else if ((!isSignedIn && isSigningIn) || isCreatingNewFile) {
		return <Spinner />;
	} else if (!isSignedIn && !isSigningIn) {
		return <Navigate to="/" replace />;
	}
	return null;
}

type DrivePermRole =
	| "organizer"
	| "owner"
	| "fileOrganizer"
	| "writer"
	| "commenter"
	| "reader";

export function getUserRole(
	fileId: string,
	files: {
		id: string;
		permissions?: { emailAddress?: string; role: string }[];
	}[],
	userEmail: string,
): DrivePermRole {
	const fileMeta = files.find((file) => file.id === fileId);
	console.log(fileMeta);
	let userRole: DrivePermRole = "owner";
	if (fileMeta?.permissions) {
		const userPermission = fileMeta.permissions.find(
			(el) => el.emailAddress === userEmail,
		);
		if (userPermission) userRole = userPermission.role as DrivePermRole;
	}

	return userRole;
}
