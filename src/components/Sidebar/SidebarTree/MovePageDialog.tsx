import { useMemo, useState } from "react";
import clsx from "clsx";
import MenuDownIcon from "mdi-react/MenuDownIcon";
import { Button as ActionButton } from "components/gsuite-components/button";
import { DialogModal } from "components/gsuite-components/modal/dialog-modal";
import { getTitleFromFile, isArchived, isPage } from "lib/helper";
import { executePageMove, moveErrorMessage } from "lib/pages/executePageMove";
import {
	resolveDropDestination,
	type MoveBlockReason,
	type PageDrop,
	type PageDropPosition,
} from "lib/pages/movePagePlan";
import { useFileTree, useRootFolderId } from "lib/query/files-queries";
import type { IFile } from "types/app-state";
import {
	Button,
	Input,
	Label,
	ListBox,
	ListBoxItem,
	Popover,
	Select,
	SelectValue,
	TextField,
	type Key,
} from "react-aria-components";

import {
	buildMyHomeTreeRoot,
	buildSidebarTreeIndexes,
	buildWikiTreeNode,
	getExpandedAncestorPageIds,
	getOverviewFileId,
	isPageUnderWikiRoot,
} from "./SidebarTree-helper";
import { WikiSidebarTree } from "./WikiSidebarTree";
import {
	listWikiSpaces,
	spaceForPage,
	spaceRootIds,
	type WikiSpace,
} from "./wikiSpaces";

const blockReasonText: Record<MoveBlockReason, string> = {
	immovable: "The home page of a space cannot be moved.",
	missing: "The destination was not found.",
	"into-subtree": "A page cannot be moved into its own child pages.",
	"same-place": "The page is already there.",
	"beside-root":
		"Nothing can sit beside a space home. Drop the page on the home to move it to the top level.",
};

type MovePageDialogProps = {
	pageId: string | null;
	onClose: () => void;
};

type PendingTarget = {
	targetPageId: string;
	dropPosition: PageDropPosition;
};

/**
 * Move dialog: browse or search a space, stage a destination, then confirm.
 * Dragging inside the dialog does not call Drive until Move is pressed.
 * Only the page being moved can be dragged; other rows are selected by click,
 * which is what a move into another space uses.
 */
export function MovePageDialog({ pageId, onClose }: MovePageDialogProps) {
	return (
		<DialogModal
			isOpen={pageId != null}
			maxWidth="3xl"
			onClose={onClose}
			title="Move"
		>
			{pageId ? (
				<MovePageForm key={pageId} onClose={onClose} pageId={pageId} />
			) : null}
		</DialogModal>
	);
}

function MovePageForm({
	pageId,
	onClose,
}: {
	pageId: string;
	onClose: () => void;
}) {
	const { data: files = [] } = useFileTree();
	const rootFolderId = useRootFolderId();
	const spaces = useMemo(
		() => listWikiSpaces(files, rootFolderId),
		[files, rootFolderId],
	);
	const rootPageIds = useMemo(() => spaceRootIds(spaces), [spaces]);
	const [chosenSpaceId, setChosenSpaceId] = useState<string | null>(null);
	const [tab, setTab] = useState<"browse" | "search">("browse");
	const [query, setQuery] = useState("");
	const [pending, setPending] = useState<PendingTarget | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [isMoving, setIsMoving] = useState(false);

	const spaceId = chosenSpaceId ?? spaceForPage(pageId, spaces, files);
	const space = spaces.find((item) => item.rootPageId === spaceId) ?? null;
	const movingFile = files.find((file) => file.id === pageId);
	const movingLabel = movingFile ? getTitleFromFile(movingFile) : "This page";

	const indexes = useMemo(() => buildSidebarTreeIndexes(files), [files]);
	const overviewId = getOverviewFileId(files, rootFolderId);
	const tree = useMemo(() => {
		if (!space) {
			return null;
		}
		if (space.rootPageId === overviewId) {
			return buildMyHomeTreeRoot(files, space.rootFolderId, indexes);
		}
		return buildWikiTreeNode(
			space.rootPageId,
			space.rootFolderId,
			space.label,
			files,
			indexes,
		);
	}, [files, indexes, overviewId, space]);

	const expandedKeys = useMemo(() => {
		if (!space) {
			return new Set<string>();
		}
		const keys = getExpandedAncestorPageIds(pageId, files, space.rootFolderId);
		if (pending) {
			for (const id of getExpandedAncestorPageIds(
				pending.targetPageId,
				files,
				space.rootFolderId,
			)) {
				keys.add(id);
			}
		}
		return keys;
	}, [files, pageId, pending, space]);

	const plan = pending
		? resolveDropDestination({
				movingPageId: pageId,
				targetPageId: pending.targetPageId,
				dropPosition: pending.dropPosition,
				rootPageIds,
				files,
			})
		: null;

	const movingInSpace = Boolean(
		space &&
			(space.rootPageId === pageId ||
				isPageUnderWikiRoot(pageId, space.rootFolderId, files)),
	);

	function stage(drop: PageDrop) {
		if (drop.pageId !== pageId) {
			return;
		}
		setPending({
			targetPageId: drop.targetPageId,
			dropPosition: drop.dropPosition,
		});
		setError(null);
	}

	function selectSpace(key: Key | null) {
		if (key == null) {
			return;
		}
		setChosenSpaceId(String(key));
		setPending(null);
		setError(null);
	}

	async function commit() {
		if (!plan?.ok || isMoving) {
			return;
		}
		setIsMoving(true);
		setError(null);
		try {
			await executePageMove(pageId, plan.destination);
			onClose();
		} catch (caught) {
			console.error(caught);
			setError(moveErrorMessage(caught));
			setIsMoving(false);
		}
	}

	const status = destinationStatus(pending, plan, files, spaces);

	return (
		<div className="flex flex-col gap-4">
			<p className="text-sm leading-relaxed text-fg-default">
				Choose a destination for “{movingLabel}”. Child pages move with it. The
				tree stays sorted by name.
			</p>

			<Select
				aria-label="Select space"
				onSelectionChange={selectSpace}
				selectedKey={space?.rootPageId ?? null}
			>
				<Label className="mb-1 block text-sm font-medium text-heading">
					Select space
				</Label>
				<Button className="flex w-full items-center justify-between rounded-md border border-edge-strong bg-surface-paper px-3 py-2 text-left outline-none data-focus-visible:shadow-focus">
					<SelectValue />
					<MenuDownIcon aria-hidden />
				</Button>
				<Popover className="z-[1100] w-(--trigger-width) overflow-auto rounded-md border border-edge bg-surface-paper shadow-lg outline-none">
					<ListBox className="max-h-60 p-1 outline-none">
						{spaces.map((item) => (
							<ListBoxItem
								key={item.rootPageId}
								className="cursor-pointer rounded px-2 py-1.5 outline-none data-focused:bg-surface-hover data-selected:text-accent"
								id={item.rootPageId}
								textValue={item.label}
							>
								{item.label}
							</ListBoxItem>
						))}
					</ListBox>
				</Popover>
			</Select>

			<div className="flex gap-4 border-b border-edge">
				<Button
					aria-pressed={tab === "browse"}
					className={tabClassName(tab === "browse")}
					onPress={() => setTab("browse")}
				>
					Browse
				</Button>
				<Button
					aria-pressed={tab === "search"}
					className={tabClassName(tab === "search")}
					onPress={() => setTab("search")}
				>
					Search
				</Button>
			</div>

			{tab === "browse" ? (
				<div>
					<p className="mb-2 text-sm text-fg-muted">
						{movingInSpace
							? "Drag the highlighted page onto a destination, or select a row."
							: "This page is in another space. Select a destination here."}
					</p>
					{tree ? (
						<WikiSidebarTree
							aria-label="Choose a destination"
							className="max-h-80 overflow-auto"
							dragPageId={pageId}
							files={files}
							fullWidth
							highlightRoute={false}
							items={[tree]}
							movingPageId={pageId}
							onPageDrop={stage}
							onSelectPage={(targetPageId) =>
								stage({ pageId, targetPageId, dropPosition: "on" })
							}
							rootPageIds={rootPageIds}
							routeExpandedKeys={expandedKeys}
							selectedPageId={pending?.targetPageId ?? null}
							showAdd={false}
						/>
					) : (
						<p className="text-sm text-fg-muted">
							This space has no pages yet.
						</p>
					)}
				</div>
			) : (
				<SearchPane
					files={files}
					onSelect={(targetPageId) =>
						stage({ pageId, targetPageId, dropPosition: "on" })
					}
					query={query}
					selectedPageId={pending?.targetPageId ?? null}
					setQuery={setQuery}
					space={space}
				/>
			)}

			<p aria-live="polite" className="min-h-6 text-sm text-fg-default">
				{status}
			</p>
			{error && (
				<p className="text-sm text-danger" role="alert">
					{error}
				</p>
			)}

			<div className="flex items-center justify-between gap-3">
				<ActionButton
					isDisabled={!pending || isMoving}
					onPress={() => {
						setPending(null);
						setError(null);
					}}
					variant="quiet"
				>
					Start over
				</ActionButton>
				<div className="flex gap-2">
					<ActionButton onPress={onClose} variant="secondary">
						Cancel
					</ActionButton>
					<ActionButton
						isDisabled={!plan?.ok || isMoving}
						isPending={isMoving}
						onPress={() => {
							void commit();
						}}
						variant="primary"
					>
						Move
					</ActionButton>
				</div>
			</div>
		</div>
	);
}

function SearchPane({
	files,
	space,
	query,
	selectedPageId,
	setQuery,
	onSelect,
}: {
	files: IFile[];
	space: WikiSpace | null;
	query: string;
	selectedPageId: string | null;
	setQuery: (value: string) => void;
	onSelect: (pageId: string) => void;
}) {
	const pages = useMemo(
		() => (space ? pagesInSpace(files, space, query) : []),
		[files, query, space],
	);

	return (
		<div>
			<TextField aria-label="Search pages" onChange={setQuery} value={query}>
				<Input
					className="mb-3 w-full rounded-md border border-edge-strong bg-surface-paper px-3 py-2 text-fg-default outline-none placeholder:text-search-placeholder data-focus-visible:shadow-focus"
					placeholder="Search pages"
				/>
			</TextField>
			<div className="max-h-80 overflow-auto">
				{pages.length === 0 ? (
					<p className="text-sm text-fg-muted">No pages found.</p>
				) : (
					pages.map((page) => (
						<Button
							key={page.id}
							className={clsx(
								"block w-full rounded px-2 py-1.5 text-left outline-none data-focus-visible:shadow-focus",
								page.id === selectedPageId
									? "bg-[#e8f0fe] text-accent"
									: "hover:bg-black/4",
							)}
							onPress={() => onSelect(page.id)}
						>
							{page.label}
						</Button>
					))
				)}
			</div>
		</div>
	);
}

function pagesInSpace(files: IFile[], space: WikiSpace, query: string) {
	const needle = query.trim().toLocaleLowerCase("en");
	const filesById = new Map(files.map((file) => [file.id, file]));
	const pages = [{ id: space.rootPageId, label: space.label }];
	for (const file of files) {
		if (file.id === space.rootPageId || file.trashed || isArchived(file)) {
			continue;
		}
		if (
			!isPage(file) ||
			!isPageUnderWikiRoot(file.id, space.rootFolderId, files, filesById)
		) {
			continue;
		}
		pages.push({ id: file.id, label: getTitleFromFile(file) });
	}
	const [root, ...rest] = pages;
	rest.sort((a, b) => a.label.localeCompare(b.label, "en"));
	const ordered = [root, ...rest];
	if (!needle) {
		return ordered;
	}
	return ordered.filter((page) =>
		page.label.toLocaleLowerCase("en").includes(needle),
	);
}

function destinationStatus(
	pending: PendingTarget | null,
	plan: ReturnType<typeof resolveDropDestination> | null,
	files: IFile[],
	spaces: WikiSpace[],
): string {
	if (!pending || !plan) {
		return "Choose a destination.";
	}
	if (!plan.ok) {
		return blockReasonText[plan.reason];
	}
	const title = labelFor(pending.targetPageId, files, spaces);
	if (pending.dropPosition === "on") {
		return `Under "${title}".`;
	}
	return `In the same folder as "${title}".`;
}

function labelFor(pageId: string, files: IFile[], spaces: WikiSpace[]): string {
	const space = spaces.find((item) => item.rootPageId === pageId);
	if (space) {
		return space.label;
	}
	const file = files.find((item) => item.id === pageId);
	return file ? getTitleFromFile(file) : "page";
}

function tabClassName(selected: boolean): string {
	return clsx(
		"-mb-px border-b-2 pb-2 text-sm font-medium outline-none data-focus-visible:shadow-focus",
		selected ? "border-accent text-accent" : "border-transparent text-fg-muted",
	);
}
