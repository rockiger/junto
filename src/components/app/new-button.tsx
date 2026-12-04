import { Link, useLocation } from "@tanstack/react-router"
import {
	getPageId,
	getParentFolderIdOfNewFile,
	isPage,
} from "components/Sidebar/Sidebar-helper"
import { useWikiTreeAddChild } from "components/Sidebar/SidebarTree/useWikiTreeAddChild"
import { useFileTree } from "lib/query/files-queries"
import PlusIcon from "mdi-react/PlusIcon"
import { useAppStore } from "store/app-store"

const NEW_BUTTON_CLASS_NAME =
	"inline-flex h-14 cursor-pointer items-center justify-center gap-3 rounded-2xl bg-surface-paper px-5 text-sm font-medium leading-none text-fg-default no-underline shadow-md/50 ring-1 ring-edge/60 outline-none transition-[background-color,box-shadow,transform] duration-200 ease-out hover:bg-icon-blue-lighter hover:shadow-md active:scale-[0.98] focus-visible:ring-4 focus-visible:ring-accent-light disabled:pointer-events-none disabled:opacity-50"

const NEW_BUTTON_TEXT_CLASS_NAME = "translate-y-[2px]"

/**
 * Desktop primary creation button rendered at the top of the sidebar.
 *
 * What: Renders a context-aware "+ New wiki" link on dashboard views and a
 * "+ New page" action button when viewing a wiki page.
 * Why: Mirrors the `c` keyboard shortcut (`useCreatePageShortcut`) and mobile
 * FAB so desktop users can create a subpage directly from any open page or
 * start a new wiki from overview screens with a single click.
 * How: Inspects the current router location with `isPage` and `getPageId`; on
 * a page it resolves the target Drive folder via `getParentFolderIdOfNewFile`
 * and delegates creation to `useWikiTreeAddChild`, while off a page it renders
 * a router `<Link to="/new">`.
 */
export function NewButton() {
	const location = useLocation()
	const addChild = useWikiTreeAddChild()
	const { data: files = [] } = useFileTree()
	const isCreatingNewFile = useAppStore((state) => state.isCreatingNewFile)

	const onPage = isPage(location)

	if (!onPage) {
		return (
			<Link
				className={NEW_BUTTON_CLASS_NAME}
				aria-label="New wiki (c)"
				aria-keyshortcuts="c"
				title="New wiki (c)"
				to="/new"
			>
				<PlusIcon size={24} className="shrink-0 text-accent" aria-hidden="true" />
				<span className={NEW_BUTTON_TEXT_CLASS_NAME}>New</span>
			</Link>
		)
	}

	const pageId = getPageId(location)
	const hasCurrentPageInTree = files.some((file) => file.id === pageId)
	const isDisabled = isCreatingNewFile || !hasCurrentPageInTree

	const handleCreateSubpage = () => {
		if (isDisabled) return
		const folderId = getParentFolderIdOfNewFile(pageId, files)
		void addChild(pageId, folderId || null)
	}

	return (
		<button
			type="button"
			className={NEW_BUTTON_CLASS_NAME}
			aria-label="New page (c)"
			aria-keyshortcuts="c"
			aria-busy={isCreatingNewFile || undefined}
			title="New page (c)"
			disabled={isDisabled}
			onClick={handleCreateSubpage}
		>
			{isCreatingNewFile ? (
				<span
					aria-hidden="true"
					className="inline-block size-5 shrink-0 animate-spin rounded-full border-2 border-accent/30 border-t-accent motion-reduce:animate-none"
				/>
			) : (
				<PlusIcon size={24} className="shrink-0 text-accent" aria-hidden="true" />
			)}
			<span className={NEW_BUTTON_TEXT_CLASS_NAME}>New</span>
		</button>
	)
}
