import { useLocation, useNavigate } from "@tanstack/react-router";
import clsx from "clsx";
import { Collection, Tree, TreeItem } from "react-aria-components";
import type { IFile } from "types/app-state";

import type { PageDrop } from "lib/pages/movePagePlan";
import { getPageId, isPage } from "../Sidebar-helper";
import type { WikiTreeNode } from "./SidebarTree-types";
import { useWikiTreeDrag } from "./useWikiTreeDrag";
import { useWikiTreeExpand } from "./useWikiTreeExpand";
import { WikiTreeItemContent } from "./WikiTreeItemContent";

const NO_ROOTS: ReadonlySet<string> = new Set();

type WikiSidebarTreeProps = {
	items: WikiTreeNode[];
	routeExpandedKeys: Set<string>;
	"aria-label": string;
	className?: string;
	files?: IFile[];
	rootPageIds?: ReadonlySet<string>;
	onPageDrop?: (drop: PageDrop) => void;
	/** Only this page can be dragged. The move dialog sets it. */
	dragPageId?: string;
	onSelectPage?: (pageId: string) => void;
	selectedPageId?: string | null;
	movingPageId?: string | null;
	showAdd?: boolean;
	fullWidth?: boolean;
	highlightRoute?: boolean;
};

export function WikiSidebarTree({
	items,
	routeExpandedKeys,
	"aria-label": ariaLabel,
	className,
	files = [],
	rootPageIds = NO_ROOTS,
	onPageDrop,
	dragPageId,
	onSelectPage,
	selectedPageId = null,
	movingPageId = null,
	showAdd = true,
	fullWidth = false,
	highlightRoute = true,
}: WikiSidebarTreeProps) {
	const navigate = useNavigate();
	const location = useLocation();
	const currentPageId = isPage(location) ? getPageId(location) : null;
	const { expandedKeys, onExpandedChange } =
		useWikiTreeExpand(routeExpandedKeys);
	const dragAndDropHooks = useWikiTreeDrag({
		enabled: Boolean(onPageDrop),
		files,
		rootPageIds,
		dragPageId,
		onPageDrop,
	});

	function renderWikiTreeItem(node: WikiTreeNode) {
		const hasChildren = node.children.length > 0;

		return (
			<TreeItem
				className="cursor-pointer outline-none data-drop-target:rounded-full data-drop-target:bg-black/5"
				hasChildItems={hasChildren}
				id={node.id}
				textValue={node.label}
			>
				<WikiTreeItemContent
					fullWidth={fullWidth}
					isActive={highlightRoute && currentPageId === node.id}
					isMoving={movingPageId === node.id}
					isSelected={selectedPageId === node.id}
					node={node}
					showAdd={showAdd}
				/>
				{hasChildren && (
					<Collection items={node.children}>{renderWikiTreeItem}</Collection>
				)}
			</TreeItem>
		);
	}

	if (items.length === 0) {
		return null;
	}

	return (
		<Tree
			aria-label={ariaLabel}
			className={clsx(
				"list-none pl-0 outline-none",
				!fullWidth && "mr-2",
				className,
			)}
			dragAndDropHooks={dragAndDropHooks}
			expandedKeys={expandedKeys}
			items={items}
			onAction={(key) => {
				const pageId = String(key);
				if (onSelectPage) {
					onSelectPage(pageId);
					return;
				}
				navigate({
					to: "/page/$id",
					params: { id: pageId },
				});
			}}
			onExpandedChange={onExpandedChange}
			selectionMode="none"
		>
			{renderWikiTreeItem}
		</Tree>
	);
}
