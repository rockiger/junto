import { Link, useNavigate, useRouter } from "@tanstack/react-router"
import { ButtonMenu } from "components/ButtonMenu"
import { IconButton } from "components/gsuite-components/icon-button"
import Spinner from "components/gsuite-components/spinner"
import { Spacer } from "components/gsuite-components/style-helpers"
import { EXT, FOLDER_NAME, OVERVIEW_NAME } from "lib/constants"
import {
	getTitleFromFile,
	isArchived,
	isWikiRootFolder,
	sortByDate,
} from "lib/helper"
import { useIsDesktop } from "lib/hooks/useMediaQuery"
import {
	cancelPageIntentPrefetch,
	schedulePageIntentPrefetch,
} from "lib/pageContentStore"
import type { MdiReactIconComponentType } from "mdi-react"
import AccountMultipleOutlineIcon from "mdi-react/AccountMultipleOutlineIcon"
import AccountPlusOutlineIcon from "mdi-react/AccountPlusOutlineIcon"
import ArchiveArrowDownOutlineIcon from "mdi-react/ArchiveArrowDownOutlineIcon"
import ArchiveArrowUpIcon from "mdi-react/ArchiveArrowUpIcon"
import DotsVerticalIcon from "mdi-react/DotsVerticalIcon"
import FileDocumentIcon from "mdi-react/FileDocumentIcon"
import FolderGoogleDriveIcon from "mdi-react/FolderGoogleDriveIcon"
import SortAlphabeticalIcon from "mdi-react/SortAlphabeticalVariantIcon"
import StarIcon from "mdi-react/StarIcon"
import StarOutlineIcon from "mdi-react/StarOutlineIcon"
import { createElement, useEffect, useMemo } from "react"
import {
	Cell,
	Column,
	GridList,
	GridListItem,
	Row,
	Table,
	TableBody,
	TableHeader,
} from "react-aria-components"
import type { IFile } from "types/app-state"
import { EmptyPlaceholder } from "./EmptyPlaceHolder"
import { type FileListActions, useFileListActions } from "./useFileListActions"

export type SortBy = "modifiedByMeTime" | "sharedWithMeTime" | "viewedByMeTime"

export type HeadingLevel = "h1" | "h2" | "h3" | "h4" | "h5" | "h6"

export type FileListTableMiddleColumn = "reason-suggested" | "date"

export type FileListComponentProps = {
	emptyIcon?: MdiReactIconComponentType
	emptyMessage?: string
	emptySubline?: string
	files: IFile[]
	header?: HeadingLevel
	isLoading?: boolean
	isScrollable?: boolean
	searchTerm: string
	setSortBy?: (sortBy: SortBy) => void
	sortBy: SortBy
	title?: string
	/** Full file tree for wiki/location labels; defaults to `files`. */
	locationLookupFiles?: IFile[]
	/** Home/Archive: reason text; Search/Starred/Shared: formatted date column. */
	tableMiddleColumn?: FileListTableMiddleColumn
	/** Suchergebnisse: archivierte Seiten mit Badge kennzeichnen. */
	markArchived?: boolean
}

function dedupeFilesById(files: IFile[]): IFile[] {
	const seen = new Set<string>()
	return files.filter((file) => {
		if (seen.has(file.id)) {
			return false
		}
		seen.add(file.id)
		return true
	})
}

function sortDisplayFiles(files: IFile[], sortBy: SortBy): IFile[] {
	return dedupeFilesById(files)
		.filter(shouldFileDisplay)
		.sort((file1, file2) =>
			sortBy === "viewedByMeTime"
				? sortByDate(file1.viewedByMeTime, file2.viewedByMeTime)
				: sortByDate(file1.modifiedByMeTime, file2.modifiedByMeTime),
		)
}

/**
 * Precomputes wiki/location labels for each displayed file in O(N) time.
 *
 * What: Indexes `locationLookupFiles` by ID and by overview-file parent folder,
 * then resolves each displayed file's ancestor wiki name with per-folder
 * memoization.
 * Why: Eliminates repeated `Array.find` scans across the full file list for
 * every displayed file and ancestor depth (O(N^2 * depth) -> O(N)).
 * How: Builds `filesById` and `overviewByParentId` in one linear pass and
 * caches resolved labels per folder ID while walking parent pointers.
 */
function buildLocationLabelByFileId(
	displayFiles: IFile[],
	locationLookupFiles: IFile[],
): Map<string, string> {
	const filesById = new Map<string, IFile>()
	const overviewByParentId = new Map<string, IFile>()

	for (const file of locationLookupFiles) {
		filesById.set(file.id, file)
		if (file.name === OVERVIEW_NAME && file.parents) {
			for (const parentId of file.parents) {
				if (parentId && !overviewByParentId.has(parentId)) {
					overviewByParentId.set(parentId, file)
				}
			}
		}
	}

	const folderLabelCache = new Map<string, string>()
	const labels = new Map<string, string>()
	for (const file of displayFiles) {
		labels.set(
			file.id,
			getLocationLabel(file, filesById, overviewByParentId, folderLabelCache),
		)
	}
	return labels
}

export default function FileListComponent({
	emptyIcon,
	emptyMessage,
	emptySubline,
	files,
	header,
	isLoading,
	searchTerm,
	setSortBy,
	sortBy,
	title,
	locationLookupFiles,
	markArchived = false,
	tableMiddleColumn = "reason-suggested",
}: FileListComponentProps) {
	const headingTag = header ?? "h1"
	const isDesktop = useIsDesktop()
	const actions = useFileListActions()

	useEffect(() => {
		if (searchTerm || title) {
			document.title = `${searchTerm ? "Search Result" : (title ?? "")} – Fulcrum.wiki`
		}
	}, [searchTerm, title])

	const hasFiles = files.length > 0

	const displayFiles = useMemo(
		() => sortDisplayFiles(files, sortBy),
		[files, sortBy],
	)

	const lookupFiles = locationLookupFiles ?? files
	const locationLabelByFileId = useMemo(
		() => buildLocationLabelByFileId(displayFiles, lookupFiles),
		[displayFiles, lookupFiles],
	)

	return (
		<div className="filelist w-full">
			<div>
				{isLoading && <Spinner />}
				{!isLoading && hasFiles && !isDesktop && (
					<FileListMobileView
						actions={actions}
						displayFiles={displayFiles}
						headingTag={headingTag}
						markArchived={markArchived}
						setSortBy={setSortBy}
						sortBy={sortBy}
						title={title}
					/>
				)}
				{!isLoading && hasFiles && isDesktop && (
					<FileListDesktopView
						actions={actions}
						displayFiles={displayFiles}
						headingTag={headingTag}
						locationLabelByFileId={locationLabelByFileId}
						markArchived={markArchived}
						setSortBy={setSortBy}
						sortBy={sortBy}
						tableMiddleColumn={tableMiddleColumn}
						title={title}
					/>
				)}
				{files.length === 0 && !isLoading && (
					<EmptyPlaceholder
						icon={emptyIcon}
						subline={emptySubline}
						title={emptyMessage}
					/>
				)}
			</div>
			{actions.archiveAlert}
			<style>{`
                    .filelist h1 {
                        border-bottom: 1px solid #dadce0;
                        font-size: 1.5rem;
                        font-weight: 400;
                        margin: 0;
                        padding: .5rem;
                    }
                    .filelist-list a {
                        border-radius: 66px;
                        color: #4285f4;
                        font-size: 1rem;
                        padding: .5rem 1rem .5rem .75rem;
                    }
                    .filelist-list a:hover {
                        background-color: #e8f0fe;
                        text-decoration: none;
                    }
                    .filelist-list a img, .filelist-list a span {
                        display: inline-block;
                        vertical-align: middle;
                    }
                `}</style>
		</div>
	)
}

type FileListHeaderProps = {
	headingTag: HeadingLevel
	setSortBy?: (sortBy: SortBy) => void
	sortBy: SortBy
	title?: string
}

function FileListSortHeader({
	headingTag,
	setSortBy,
	sortBy,
	title,
}: FileListHeaderProps) {
	const sortLabel =
		sortBy === "viewedByMeTime"
			? "Last opened by me"
			: sortBy === "sharedWithMeTime"
				? "Shared with me"
				: "Last modified by me"

	return (
		<>
			{title ? (
				<>
					{createElement(headingTag, {}, title)}
					<Spacer />
				</>
			) : null}
			{setSortBy ? (
				<div className="flex items-center">
					<strong className="font-semibold mr-2 text-text-muted translate-y-px">
						{sortLabel}
					</strong>
					<ButtonMenu
						items={[
							{
								key: 1,
								name: "Last modified by me",
								handler: () => setSortBy("modifiedByMeTime"),
								active: sortBy === "modifiedByMeTime",
							},
							{
								key: 2,
								name: "Last opened by me",
								handler: () => setSortBy("viewedByMeTime"),
								active: sortBy === "viewedByMeTime",
							},
						]}
						selectable={true}
					>
						<SortAlphabeticalIcon />
					</ButtonMenu>
				</div>
			) : null}
		</>
	)
}

/** Kennzeichnet eine archivierte Seite in der Ergebnisliste. */
function ArchivedMark() {
	return (
		<span className="shrink-0 rounded-full bg-grey-200 px-2 py-0.5 text-xs font-medium text-text-muted">
			Archived
		</span>
	)
}

type FileListMobileViewProps = FileListHeaderProps & {
	actions: FileListActions
	displayFiles: IFile[]
	markArchived: boolean
}

function FileListMobileView({
	actions,
	displayFiles,
	headingTag,
	markArchived,
	setSortBy,
	sortBy,
	title,
}: FileListMobileViewProps) {
	return (
		<GridList aria-label="Wiki pages" className="flex flex-col gap-0.5 px-2">
			<GridListItem
				className="bg-surface-paper flex cursor-pointer rounded-b-lg rounded-t-2xl px-3 py-5 text-inherit no-underline outline-none focus-visible:shadow-(--shadow-focus)"
				textValue={title ?? "Wiki pages"}
			>
				<FileListSortHeader
					headingTag={headingTag}
					setSortBy={setSortBy}
					sortBy={sortBy}
					title={title}
				/>
			</GridListItem>
			{displayFiles.map((file) => {
				const archived = isArchived(file)
				return (
					<GridListItem
						key={file.id}
						className="bg-surface-paper flex items-center gap-1 rounded-lg pr-1 text-inherit outline-none focus-visible:shadow-(--shadow-focus)"
						textValue={getTitleFromFile(file)}
					>
						<Link
							className="flex min-w-0 flex-1 items-center py-3 pl-3 pr-1 text-inherit no-underline outline-none"
							params={{ id: file.id }}
							preload="intent"
							to="/page/$id"
						>
							<div className="flex items-center justify-center pr-3">
								<div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-icon-surface">
									<FileDocumentIcon className="text-icon-blue" size={30} />
								</div>
							</div>
							<div className="flex min-w-0 flex-col justify-between">
								<p className="flex min-w-0 items-center gap-2 text-lg">
									<span className="truncate">{getTitleFromFile(file)}</span>
									{markArchived && archived ? <ArchivedMark /> : null}
								</p>
								<p className="flex font-medium text-sm text-text-muted">
									{file.starred && (
										<StarIcon className="inline h-3 mr-1 translate-y-0.75 w-3" />
									)}
									{formatFileModifiedCaption(file.modifiedTime)}
								</p>
							</div>
						</Link>
						<div className="shrink-0">
							<ButtonMenu
								items={[
									{
										key: "star",
										name: file.starred ? "Unstar" : "Star",
										icon: file.starred ? StarIcon : StarOutlineIcon,
										handler: () => {
											void actions.toggleStar(file)
										},
									},
									{
										key: "share",
										name: "Share",
										icon: AccountPlusOutlineIcon,
										handler: () => actions.shareFile(file),
									},
									{
										key: "archive",
										name: archived ? "Restore" : "Archive",
										icon: archived
											? ArchiveArrowUpIcon
											: ArchiveArrowDownOutlineIcon,
										handler: () => actions.toggleArchive(file),
									},
								]}
								position="right"
								tooltip="Page actions"
							>
								<DotsVerticalIcon size={20} />
							</ButtonMenu>
						</div>
					</GridListItem>
				)
			})}
		</GridList>
	)
}

type FileListDesktopViewProps = FileListHeaderProps & {
	actions: FileListActions
	displayFiles: IFile[]
	locationLabelByFileId: Map<string, string>
	markArchived: boolean
	tableMiddleColumn: FileListTableMiddleColumn
}

function FileListDesktopView({
	actions,
	displayFiles,
	headingTag,
	locationLabelByFileId,
	markArchived,
	setSortBy,
	sortBy,
	tableMiddleColumn,
	title,
}: FileListDesktopViewProps) {
	const navigate = useNavigate()
	const router = useRouter()
	const middleColumnLabel =
		tableMiddleColumn === "reason-suggested"
			? "Reason suggested"
			: sortBy === "viewedByMeTime"
				? "Date opened"
				: "Date modified"

	return (
		<div className="w-full px-2">
			{(title || setSortBy) && (
				<div className="bg-surface-paper mb-1 flex items-center rounded-t-2xl px-3 py-5">
					<FileListSortHeader
						headingTag={headingTag}
						setSortBy={setSortBy}
						sortBy={sortBy}
						title={title}
					/>
				</div>
			)}
			<Table
				aria-label="Wiki pages"
				className="w-full border-collapse border-none bg-surface-paper text-sm"
			>
				<TableHeader className="border-b border-divider">
					<Column
						className="px-3 py-2 text-left font-normal text-text-muted"
						id="name"
						isRowHeader
					>
						Name
					</Column>
					<Column
						className="px-3 py-2 text-left font-normal text-text-muted"
						id="date"
					>
						{middleColumnLabel}
					</Column>
					<Column
						className="max-w-48 px-3 py-2 text-left font-normal text-text-muted"
						id="location"
					>
						Location
					</Column>
					<Column
						className="w-32 px-3 py-2 text-right font-normal text-text-muted"
						id="actions"
					>
						<span className="sr-only">Actions</span>
					</Column>
				</TableHeader>
				<TableBody items={displayFiles}>
					{(file) => {
						const archived = isArchived(file)
						return (
							<Row
								className="group/row cursor-pointer outline-none last:[&>td]:border-b-0 hover:bg-surface-hover focus-visible:shadow-(--shadow-focus)"
								id={file.id}
								onAction={() => {
									navigate({
										to: "/page/$id",
										params: { id: file.id },
									})
								}}
								onHoverStart={() => {
									schedulePageIntentPrefetch(file.id, () => {
										void router
											.preloadRoute({
												to: "/page/$id",
												params: { id: file.id },
											})
											.catch(() => {})
									})
								}}
								onHoverEnd={() => {
									cancelPageIntentPrefetch(file.id)
								}}
								textValue={getTitleFromFile(file)}
							>
								<Cell className="border-b border-divider px-3 py-3">
									<div className="flex min-w-0 items-center gap-3">
										<FileDocumentIcon className="text-icon-blue" size={22} />
										<span className="flex min-w-0 items-center gap-1.5 truncate text-text-default">
											{file.starred && (
												<StarIcon className="inline h-3 w-3 shrink-0 text-text-muted" />
											)}
											<span className="truncate">
												{getTitleFromFile(file)}
											</span>
											{markArchived && archived ? <ArchivedMark /> : null}
											{file.shared && (
												<AccountMultipleOutlineIcon
													className="shrink-0 text-fg-muted"
													size={16}
												/>
											)}
										</span>
									</div>
								</Cell>
								<Cell className="border-b border-divider px-3 py-3 text-text-muted">
									{tableMiddleColumn === "reason-suggested"
										? getReasonSuggestedCaption(sortBy, file)
										: getDateColumnCaption(sortBy, file)}
								</Cell>
								<Cell className="max-w-48 border-b border-divider px-3 py-3 text-text-muted">
									<div className="flex min-w-0 items-center gap-2">
										<FolderGoogleDriveIcon
											className="shrink-0 text-fg-muted"
											size={18}
										/>
										<span className="truncate">
											{locationLabelByFileId.get(file.id) ?? ""}
										</span>
									</div>
								</Cell>
								<Cell className="w-32 border-b border-divider px-3 py-1.5 text-right">
									<div className="flex items-center justify-end gap-0.5 opacity-0 transition-opacity group-hover/row:opacity-100 group-focus-within/row:opacity-100">
										<IconButton
											ariaLabel="Share"
											className="size-8"
											onPress={() => actions.shareFile(file)}
											tooltip="Share"
										>
											<AccountPlusOutlineIcon size={18} />
										</IconButton>
										<IconButton
											ariaLabel={file.starred ? "Unstar" : "Star"}
											className="size-8"
											onPress={() => {
												void actions.toggleStar(file)
											}}
											tooltip={file.starred ? "Unstar" : "Star"}
										>
											{file.starred ? (
												<StarIcon size={18} style={{ color: "#fbbc05" }} />
											) : (
												<StarOutlineIcon size={18} />
											)}
										</IconButton>
										<IconButton
											ariaLabel={archived ? "Restore" : "Archive"}
											className="size-8"
											onPress={() => actions.toggleArchive(file)}
											tooltip={archived ? "Restore" : "Archive"}
										>
											{archived ? (
												<ArchiveArrowUpIcon size={18} />
											) : (
												<ArchiveArrowDownOutlineIcon size={18} />
											)}
										</IconButton>
									</div>
								</Cell>
							</Row>
						)
					}}
				</TableBody>
			</Table>
		</div>
	)
}

type FormatFileModifiedCaptionOptions = {
	locale?: Intl.LocalesArgument
	now?: Date
}

const defaultDateWithYearFormatter = new Intl.DateTimeFormat(undefined, {
	day: "numeric",
	month: "short",
	year: "numeric",
})

const defaultDateSameYearFormatter = new Intl.DateTimeFormat(undefined, {
	day: "numeric",
	month: "short",
})

const defaultTimeFormatter = new Intl.DateTimeFormat(undefined, {
	hour: "2-digit",
	minute: "2-digit",
	hour12: false,
})

const defaultRelativeDayFormatter = new Intl.RelativeTimeFormat(undefined, {
	numeric: "auto",
})

/**
 * ISO-Zeitstempel (z. B. Google&nbsp;Drive `modifiedTime`) für die Dateiliste:
 * nur Uhrzeit (heute), „Gestern“/„Yesterday“ … (über `RelativeTimeFormat`), Datum ohne Jahr
 * (&gt;= 2 lokale Kalendertage, gleiches Jahr), sonst Datum mit Jahr.
 */
function formatFileModifiedCaption(
	modifiedTimeIso: string | undefined,
	options?: FormatFileModifiedCaptionOptions,
): string {
	const { locale, now = new Date() } = options ?? {}

	if (modifiedTimeIso === undefined || modifiedTimeIso === "") {
		return ""
	}

	const modified = new Date(modifiedTimeIso)
	if (Number.isNaN(modified.getTime())) {
		return modifiedTimeIso
	}

	const calendarDaysBehind = calendarDaysBehindLocal(now, modified)

	if (calendarDaysBehind < 0) {
		return locale
			? new Intl.DateTimeFormat(locale, {
					day: "numeric",
					month: "short",
					year: "numeric",
				}).format(modified)
			: defaultDateWithYearFormatter.format(modified)
	}

	if (calendarDaysBehind === 0) {
		return locale
			? new Intl.DateTimeFormat(locale, {
					hour: "2-digit",
					minute: "2-digit",
					hour12: false,
				}).format(modified)
			: defaultTimeFormatter.format(modified)
	}

	if (calendarDaysBehind === 1) {
		return locale
			? new Intl.RelativeTimeFormat(locale, {
					numeric: "auto",
				}).format(-1, "day")
			: defaultRelativeDayFormatter.format(-1, "day")
	}

	const sameCalendarYear = modified.getFullYear() === now.getFullYear()

	if (!sameCalendarYear) {
		return locale
			? new Intl.DateTimeFormat(locale, {
					day: "numeric",
					month: "short",
					year: "numeric",
				}).format(modified)
			: defaultDateWithYearFormatter.format(modified)
	}

	return locale
		? new Intl.DateTimeFormat(locale, {
				day: "numeric",
				month: "short",
			}).format(modified)
		: defaultDateSameYearFormatter.format(modified)
}

/**
 * Ganze Kalendertage, die `past` relativ zu `later` zurückliegt (lokaler Kalender).
 * `0` = selber Tag, `1` = gestern, …
 */
function calendarDaysBehindLocal(later: Date, past: Date): number {
	const laterStart = Date.UTC(
		later.getFullYear(),
		later.getMonth(),
		later.getDate(),
	)
	const pastStart = Date.UTC(
		past.getFullYear(),
		past.getMonth(),
		past.getDate(),
	)
	const msDay = 24 * 60 * 60 * 1000
	return Math.round((laterStart - pastStart) / msDay)
}

function shouldFileDisplay(file: IFile): boolean {
	const { name, trashed } = file
	return name.endsWith(EXT) && !trashed
}

function formatReasonSuggestedDate(iso: string | undefined): string {
	if (!iso) {
		return ""
	}
	const date = new Date(iso)
	if (Number.isNaN(date.getTime())) {
		return ""
	}
	return defaultDateSameYearFormatter.format(date)
}

function getDateColumnCaption(sortBy: SortBy, file: IFile): string {
	const timeIso =
		sortBy === "viewedByMeTime"
			? file.viewedByMeTime
			: (file.modifiedByMeTime ?? file.modifiedTime)
	return formatFileModifiedCaption(timeIso)
}

function getReasonSuggestedCaption(sortBy: SortBy, file: IFile): string {
	let action: string
	let timeIso: string | undefined

	if (sortBy === "viewedByMeTime") {
		action = "You opened"
		timeIso = file.viewedByMeTime
	} else if (sortBy === "sharedWithMeTime") {
		action = "Shared with you"
		timeIso =
			typeof file.sharedWithMeTime === "string"
				? file.sharedWithMeTime
				: file.modifiedByMeTime
	} else {
		action = "You modified"
		timeIso = file.modifiedByMeTime
	}

	const date = formatReasonSuggestedDate(timeIso)
	return date ? `${action} • ${date}` : action
}

function getLocationLabel(
	file: IFile,
	filesById: Map<string, IFile>,
	overviewByParentId: Map<string, IFile>,
	folderLabelCache: Map<string, string>,
): string {
	let current: IFile | undefined = file
	const visited = new Set<string>()
	const traversedFolderIds: string[] = []
	let resolvedLabel = ""

	while (current?.parents?.[0]) {
		if (visited.has(current.id)) {
			break
		}
		visited.add(current.id)
		const parentId = current.parents[0]
		const cached = folderLabelCache.get(parentId)
		if (cached !== undefined) {
			resolvedLabel = cached
			break
		}

		const parent = filesById.get(parentId)
		if (!parent) {
			break
		}

		traversedFolderIds.push(parent.id)

		if (isWikiRootFolder(parent)) {
			resolvedLabel = getWikiDisplayName(parent, overviewByParentId)
			break
		}

		if (parent.name === FOLDER_NAME) {
			const overview = overviewByParentId.get(parent.id)
			resolvedLabel = overview ? getTitleFromFile(overview) : ""
			break
		}

		current = parent
	}

	for (const folderId of traversedFolderIds) {
		folderLabelCache.set(folderId, resolvedLabel)
	}

	return resolvedLabel
}

function getWikiDisplayName(
	wikiRootFolder: IFile,
	overviewByParentId: Map<string, IFile>,
): string {
	const overview = overviewByParentId.get(wikiRootFolder.id)

	const pageName = overview?.properties?.pageName
	if (typeof pageName === "string" && pageName.length > 0) {
		return pageName
	}

	return getTitleFromFile(wikiRootFolder) || wikiRootFolder.name
}
