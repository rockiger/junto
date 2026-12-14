// @ts-nocheck

import { useLocation, useNavigate } from "@tanstack/react-router"
import { MobileCreateFab } from "components/app/mobile-create-fab"
import Alert from "components/gsuite-components/alert/alert"
import { Hint } from "components/gsuite-components/hint"
import { PageButtons, ToggleReadOnlyButton } from "components/pageButtons"
import { PageMenu } from "components/pageButtons/PageMenu"
import { countWords } from "components/pageButtons/page-stats-helper"
import { ToggleStarredButton } from "components/pageButtons/ToggleStarredButton"
import { getParentFolderIdOfNewFile } from "components/Sidebar/Sidebar-helper"
import { useWikiTreeAddChild } from "components/Sidebar/SidebarTree/useWikiTreeAddChild"
import { Event } from "components/Tracking"
import { isHotkey } from "is-hotkey"
import { API_KEY, OVERVIEW_NAME } from "lib/constants"
import { recordFeedbackEngagement } from "lib/feedbackPrompt"
import { updateMetadata } from "lib/gdrive"
import { getMetaById } from "lib/helper"
import {
	type PageWidth,
	parsePageContent,
	serializePageContent,
} from "lib/pageWidth"
import { patchFileCaches } from "lib/query/files-cache"
import { useFileTree } from "lib/query/files-queries"
import { queryClient } from "lib/query/query-client"
import {
	hasOpenOverlay,
	isEditableTarget,
	isHelpModSlash,
	isPlainKey,
	isSearchModP,
} from "lib/shortcuts/keyboard"
import { debounce } from "lodash"
import { useSnackbar } from "notistack"
import React, {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react"
import { Beforeunload } from "react-beforeunload"
import { useAppStore } from "store/app-store"
import {
	convertFilesToAutocompletItems,
	initStorage,
	save,
} from "./Editor-helper"
import LexicalWikiEditor from "./lexical"
import { preloadEditModeBundle } from "./lexical/plugins/loadEditModeBundle"

const isSaveHotkey = isHotkey("mod+Enter")
const EDITOR_STYLE = {
	fontSize: "1rem",
	padding: "2rem 1.25rem",
	overflowY: "auto",
}

const EditorLogic = React.forwardRef(
	(
		{
			beforeEnterEdit,
			canEdit,
			checkRemoteUpdate,
			contentReloadKey = 0,
			fileId,
			fileLoaded,
			fileName,
			initialValue,
			inputRef,
			knownRemoteModifiedTimeRef,
			onReloadFromRemote,
			setEditorDelta,
			...props
		},
		editorRef,
	) => {
		const { data: initialFiles = [] } = useFileTree()
		const addChild = useWikiTreeAddChild()
		const isCreatingNewFile = useAppStore((state) => state.isCreatingNewFile)
		const { enqueueSnackbar } = useSnackbar()
		const navigate = useNavigate()
		const { searchStr } = useLocation()
		const hasEdit =
			searchStr === "?edit" ||
			(searchStr.startsWith("?") &&
				new URLSearchParams(searchStr.slice(1)).has("edit"))
		const [readOnly, setReadOnly] = useState(!hasEdit)

		/**
		 * Removes the `edit` query parameter from the current URL without adding a
		 * history entry or resetting scroll position.
		 *
		 * What: Replaces the current route's search params with a copy omitting `edit`.
		 * Why: Prevents a subsequent browser reload from re-opening the page in edit
		 * mode after the user saves or leaves edit mode.
		 * How: Checks `hasEdit` and calls TanStack Router's `navigate` with
		 * `replace: true`, `resetScroll: false`, and `hash: true`.
		 */
		const clearEditSearchParam = useCallback(() => {
			if (!hasEdit) return
			void navigate({
				to: ".",
				search: (prev) => {
					const { edit: _edit, ...rest } = prev ?? {}
					return rest
				},
				hash: true,
				replace: true,
				resetScroll: false,
			})
		}, [hasEdit, navigate])
		const [reloadConfirmOpen, setReloadConfirmOpen] = useState(false)
		const parsedInitial = useMemo(
			() => parsePageContent(initialValue),
			[initialValue],
		)
		const [pageWidth, setPageWidth] = useState<PageWidth>(
			parsedInitial.pageWidth,
		)
		const pageWidthRef = useRef(pageWidth)
		const checkingRemoteUpdateRef = useRef(false)
		const lastRemoteCheckRef = useRef(0)
		const readOnlyRef = useRef(readOnly)
		const pageShortcutRef = useRef(null)
		const localEditorRef = useRef(null)
		const lastTrackedSavedContentRef = useRef(initialValue)

		/**
		 * Attaches the Lexical imperative handle to both the local ref and the
		 * forwarded parent ref.
		 *
		 * What: Keeps a local reference for reading document text while preserving
		 * parent focus control from `Page`.
		 * Why: `PageMenu` needs live word counts without changing `Page`'s ref API.
		 * How: Stores the instance in `localEditorRef` and forwards it to either a
		 * callback ref or a mutable ref object.
		 */
		const setMergedEditorRef = useCallback(
			(instance) => {
				localEditorRef.current = instance
				if (typeof editorRef === "function") {
					editorRef(instance)
				} else if (editorRef) {
					editorRef.current = instance
				}
			},
			[editorRef],
		)

		useEffect(() => {
			readOnlyRef.current = readOnly
		}, [readOnly])

		const editorBody = parsedInitial.body

		const autocompleteItems = useMemo(
			() => convertFilesToAutocompletItems(initialFiles),
			[initialFiles],
		)

		useEffect(() => {
			pageWidthRef.current = pageWidth
		}, [pageWidth])

		useEffect(() => {
			setPageWidth(parsedInitial.pageWidth)
		}, [fileId, parsedInitial.pageWidth])

		useEffect(() => {
			async function onKeyDown(ev) {
				const shortcut = pageShortcutRef.current
				if (!shortcut) return
				const typing = isEditableTarget(ev.target)
				const overlay = hasOpenOverlay()
				if (
					isPlainKey(ev, "e") &&
					shortcut.readOnly === true &&
					shortcut.canEdit &&
					!typing &&
					!overlay
				) {
					ev.stopPropagation()
					ev.preventDefault()
					if (shortcut.beforeEnterEdit) {
						await shortcut.beforeEnterEdit()
					}
					setReadOnly(false)
					Event("Editor", "Activate Editor", "Keyboard Shortcut")
				} else if (isSaveHotkey(ev) && shortcut.readOnly === false) {
					ev.stopPropagation()
					ev.preventDefault()
					setReadOnly(true)
					shortcut.clearEditSearchParam()
					await shortcut.saveToDriveAndLocalDB(
						shortcut.fileId,
						shortcut.initialValue,
					)
					Event("Editor", "Deactivate Editor", "Keyboard Shortcut")
				} else if (
					isPlainKey(ev, "f") &&
					shortcut.canEdit &&
					!typing &&
					!overlay
				) {
					ev.stopPropagation()
					ev.preventDefault()
					shortcut.toggleStar()
				} else if (
					isPlainKey(ev, "r") &&
					shortcut.canEdit &&
					shortcut.readOnly &&
					shortcut.fileName !== OVERVIEW_NAME &&
					!typing &&
					!overlay
				) {
					ev.stopPropagation()
					ev.preventDefault()
					shortcut.inputRef?.current?.focus()
					shortcut.inputRef?.current?.select()
				}
			}
			window.addEventListener("keydown", onKeyDown)

			return function cleanup() {
				window.removeEventListener("keydown", onKeyDown)
			}
			// eslint-disable-next-line
		}, [readOnly])

		useEffect(() => {
			initStorage(initialValue, fileId)
			return async () => {
				console.log("useEffect for save") // check if gets fired to often
				await saveToDriveAndLocalDB(fileId, initialValue)
			}
			// eslint-disable-next-line
		}, [])

		/**
		 * Flushes pending Markdown drafts and persists real page changes to Google
		 * Drive and local caches.
		 *
		 * What: Calls `save(fileId, initialValue)`, emits `"Page Saved"` once per
		 * distinct content snapshot written to Drive, and updates TanStack Query
		 * modified timestamps.
		 * Why: Tracks genuine user edits saved to Google Drive without firing on
		 * 300 ms localStorage debounces, failed offline saves, or redundant unmount
		 * saves after an explicit save.
		 * How: Compares the saved `localStorage` snapshot against
		 * `lastTrackedSavedContentRef.current` whenever `savedToDrive` is `true`.
		 */
		async function saveToDriveAndLocalDB(fileId, initialValue) {
			console.log("saveToDriveAndLocalDB")
			onChangeMarkdown.flush()
			const { modifiedTime = undefined, savedToDrive = false } = await save(
				fileId,
				initialValue,
			)
			if (savedToDrive) {
				const savedContent = localStorage.getItem(fileId) || ""
				if (savedContent !== lastTrackedSavedContentRef.current) {
					lastTrackedSavedContentRef.current = savedContent
					Event("Activation", "Page Saved")
					recordFeedbackEngagement()
				}
			}
			if (modifiedTime) {
				if (knownRemoteModifiedTimeRef) {
					knownRemoteModifiedTimeRef.current = modifiedTime
				}
				patchFileCaches(
					queryClient,
					{ modifiedByMeTime: modifiedTime, modifiedTime },
					fileId,
				)
			}
		}
		async function onClickToggleButton(ev) {
			ev.preventDefault()
			ev.stopPropagation()
			if (readOnly === true) {
				if (beforeEnterEdit) {
					await beforeEnterEdit()
				}
				setReadOnly(false)
				Event("Editor", "Activate Editor", "Button")
			} else if (readOnly === false) {
				setReadOnly(true)
				clearEditSearchParam()
				Event("Editor", "Deactivate Editor", "Button")
				await saveToDriveAndLocalDB(fileId, initialValue)
			}
		}
		const saveChecklistChanges = useMemo(
			() =>
				debounce(() => {
					saveToDriveAndLocalDB(fileId, initialValue)
				}, 500),
			// eslint-disable-next-line react-hooks/exhaustive-deps
			[fileId, initialValue],
		)

		useEffect(() => {
			return () => {
				saveChecklistChanges.cancel()
			}
		}, [saveChecklistChanges])

		/**
		 * Debounced Markdown serializer & localStorage draft writer.
		 *
		 * What: Accepts either a serialized Markdown string or a lazy `() => string`
		 * exporter closure, running the export once per 300 ms typing pause (or
		 * synchronously on `.flush()` before saving / switching page width).
		 * Why: Deferring `$exportWikiMarkdown()` out of every keystroke avoids
		 * serializing the entire document tree on every typed character.
		 * How: Evaluates `markdownOrGetter` inside the debounced callback and
		 * wraps it with the current `pageWidthRef.current` frontmatter.
		 */
		const onChangeMarkdown = useMemo(
			() =>
				debounce((markdownOrGetter) => {
					const markdown =
						typeof markdownOrGetter === "function"
							? markdownOrGetter()
							: markdownOrGetter
					const full = serializePageContent(markdown, pageWidthRef.current)
					localStorage.setItem(fileId, full)
				}, 300),
			[fileId],
		)

		useEffect(() => {
			if (contentReloadKey === 0) return
			initStorage(initialValue, fileId)
			lastTrackedSavedContentRef.current = initialValue
			onChangeMarkdown.cancel()
			saveChecklistChanges.cancel()
		}, [
			contentReloadKey,
			fileId,
			initialValue,
			onChangeMarkdown,
			saveChecklistChanges,
		])

		useEffect(() => {
			if (!fileLoaded || !checkRemoteUpdate || !onReloadFromRemote) {
				return
			}

			const handleRefocus = async () => {
				if (document.visibilityState !== "visible") return
				if (reloadConfirmOpen) return

				const now = Date.now()
				if (now - lastRemoteCheckRef.current < 1000) return
				if (checkingRemoteUpdateRef.current) return

				checkingRemoteUpdateRef.current = true
				lastRemoteCheckRef.current = now

				try {
					const hasUpdate = await checkRemoteUpdate()
					if (!hasUpdate) return

					if (readOnlyRef.current) {
						const reloaded = await onReloadFromRemote()
						if (reloaded) {
							enqueueSnackbar("Page updated.", {
								autoHideDuration: 3000,
							})
						}
					} else {
						setReloadConfirmOpen(true)
					}
				} finally {
					checkingRemoteUpdateRef.current = false
				}
			}

			document.addEventListener("visibilitychange", handleRefocus)
			window.addEventListener("focus", handleRefocus)

			return () => {
				document.removeEventListener("visibilitychange", handleRefocus)
				window.removeEventListener("focus", handleRefocus)
			}
		}, [
			checkRemoteUpdate,
			enqueueSnackbar,
			fileLoaded,
			onReloadFromRemote,
			reloadConfirmOpen,
		])

		const confirmRemoteReload = async () => {
			onChangeMarkdown.flush()
			saveChecklistChanges.cancel()
			const reloaded = await onReloadFromRemote()
			if (reloaded) {
				setReadOnly(true)
				clearEditSearchParam()
			}
			setReloadConfirmOpen(false)
		}

		const handleMarkdownChange = useCallback(
			(markdownOrGetter) => {
				onChangeMarkdown(markdownOrGetter)
				if (readOnly && canEdit) {
					saveChecklistChanges()
				}
			},
			[canEdit, onChangeMarkdown, readOnly, saveChecklistChanges],
		)

		const handlePageWidthChange = useCallback(
			(nextPageWidth: PageWidth) => {
				setPageWidth(nextPageWidth)
				pageWidthRef.current = nextPageWidth
				onChangeMarkdown.flush()
				const stored = localStorage.getItem(fileId) || ""
				const { body } = parsePageContent(stored)
				const full = serializePageContent(body, nextPageWidth)
				localStorage.setItem(fileId, full)
				saveToDriveAndLocalDB(fileId, initialValue)
			},
			// eslint-disable-next-line react-hooks/exhaustive-deps
			[fileId, initialValue, onChangeMarkdown],
		)

		const handlePageWidthSelect = useCallback(
			(nextPageWidth: PageWidth) => {
				if (nextPageWidth === pageWidth) return
				if (canEdit) {
					handlePageWidthChange(nextPageWidth)
				} else {
					setPageWidth(nextPageWidth)
					pageWidthRef.current = nextPageWidth
				}
			},
			[canEdit, handlePageWidthChange, pageWidth],
		)

		const onKeyDown = (ev) => {
			if (!readOnly && ev.key === "Escape") {
				if (!hasOpenOverlay()) {
					ev.preventDefault()
					ev.stopPropagation()
					setReadOnly(true)
					clearEditSearchParam()
					void saveToDriveAndLocalDB(fileId, initialValue)
					Event("Editor", "Deactivate Editor", "Keyboard Shortcut")
				}
				return
			}
			if (!readOnly) {
				if (isSaveHotkey(ev) || isSearchModP(ev)) return
				if (isHelpModSlash(ev, true) && ev.code === "Slash") return
				ev.stopPropagation()
			}
		}

		const star = async (fileId) => {
			console.log("star page")
			patchFileCaches(queryClient, { starred: true }, fileId)
			await updateMetadata(fileId, { starred: true })
		}

		const unstar = async (fileId) => {
			console.log("unstar page")
			patchFileCaches(queryClient, { starred: false }, fileId)
			await updateMetadata(fileId, { starred: false })
		}

		const toggleStar = () => {
			if (getMetaById(fileId, initialFiles).starred) {
				unstar(fileId)
			} else {
				star(fileId)
			}
		}

		useEffect(() => {
			pageShortcutRef.current = {
				beforeEnterEdit,
				canEdit,
				clearEditSearchParam,
				fileId,
				fileName,
				initialValue,
				inputRef,
				readOnly,
				saveToDriveAndLocalDB,
				toggleStar,
			}
		})

		const canCreateSubpage =
			canEdit && readOnly && initialFiles.some((file) => file.id === fileId)

		/**
		 * Creates a subpage under the currently opened wiki page.
		 *
		 * Why: Mirrors the desktop sidebar `+` button and `c` shortcut on mobile
		 * viewports where the sidebar hover action is not available.
		 *
		 * How: Resolves the target Drive child folder via
		 * `getParentFolderIdOfNewFile` and delegates creation + navigation to
		 * `useWikiTreeAddChild`.
		 */
		const handleAddSubpage = useCallback(() => {
			if (isCreatingNewFile) return
			if (!initialFiles.some((file) => file.id === fileId)) return
			const folderId = getParentFolderIdOfNewFile(fileId, initialFiles)
			void addChild(fileId, folderId || null)
		}, [addChild, fileId, initialFiles, isCreatingNewFile])

		/**
		 * Focuses the page title input (`input#editorInput`) and places the caret
		 * at the end of its current value.
		 *
		 * Why: Triggered when pressing `ArrowUp` on the first line of the Lexical
		 * editor so the user can immediately continue editing the page title.
		 *
		 * How: Reads `inputRef.current`, calls `focus()`, and moves the selection
		 * range to `value.length`. Returns `false` if no editable title input is
		 * mounted (e.g. overview page or read-only permissions).
		 */
		const focusTitleInput = useCallback(() => {
			const input = inputRef?.current
			if (!input) return false
			input.focus()
			const end = input.value.length
			input.setSelectionRange(end, end)
			return true
		}, [inputRef])

		/**
		 * Computes the current word count of the page body on demand.
		 *
		 * What: Reads plain text from Lexical and counts whitespace-delimited words.
		 * Why: Called only when opening `PageMenu` so typing incurs zero overhead.
		 * How: Prefers `localEditorRef.current.getTextContent()` and falls back to
		 * `editorBody` if the editor handle is unavailable.
		 */
		const getWordCount = useCallback(() => {
			const text = localEditorRef.current?.getTextContent?.()
			if (typeof text === "string") {
				return countWords(text)
			}
			return countWords(editorBody)
		}, [editorBody])

		// TODO: Move to editor-component
		return (
			<div onKeyDown={onKeyDown}>
				<PageButtons>
					{canEdit && (
						<>
							<Hint id="edit_page" scope="wiki_page">
								<ToggleReadOnlyButton
									readOnly={readOnly}
									onClick={onClickToggleButton}
									onHoverStart={readOnly ? preloadEditModeBundle : undefined}
									onFocus={readOnly ? preloadEditModeBundle : undefined}
								/>
							</Hint>
							<Hint id="star_page" scope="wiki_page">
								<ToggleStarredButton
									isStarred={_.thread(
										fileId,
										[getMetaById, initialFiles],
										[_.get, ["starred"], false],
									)}
									onClick={toggleStar}
								/>
							</Hint>
						</>
					)}
					<Hint id="page_menu" scope="wiki_page">
						<PageMenu
							canEdit={canEdit}
							fileId={fileId}
							getWordCount={getWordCount}
							onPageWidthChange={handlePageWidthSelect}
							pageWidth={pageWidth}
						/>
					</Hint>
				</PageButtons>
				<LexicalWikiEditor
					key={`${fileId}-${contentReloadKey}`}
					apiKey={API_KEY}
					canEdit={canEdit}
					fileId={fileId}
					initialValue={editorBody}
					items={autocompleteItems}
					onChangeEditorState={handleMarkdownChange}
					onChangeMarkdown={handleMarkdownChange}
					onFocusTitle={focusTitleInput}
					pageFileName={fileName}
					pageWidth={pageWidth}
					ref={setMergedEditorRef}
					readOnly={readOnly}
					style={EDITOR_STYLE}
				/>
				{canEdit && !readOnly && (
					<Beforeunload
						onBeforeunload={async () => {
							saveChecklistChanges.flush()
							onChangeMarkdown.flush()
							await saveToDriveAndLocalDB(fileId, initialValue)
						}}
					/>
				)}
				<Alert
					isOpen={reloadConfirmOpen}
					title="Page updated"
					onClose={() => setReloadConfirmOpen(false)}
					onOk={confirmRemoteReload}
					okLabel="Reload"
					cancelLabel="Keep editing"
					maxWidth="sm"
				>
					This page was updated elsewhere. Reload the latest version? Unsaved
					changes will be lost.
				</Alert>
				{canCreateSubpage && (
					<MobileCreateFab
						ariaLabel="New subpage (c)"
						title="New subpage (c)"
						onClick={handleAddSubpage}
						disabled={isCreatingNewFile}
					/>
				)}
			</div>
		)
	},
)
export default EditorLogic
