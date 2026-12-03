import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import {
	cancelPageIntentPrefetch,
	schedulePageIntentPrefetch,
} from "lib/pageContentStore";
import CircleSmallIcon from "mdi-react/CircleSmallIcon";
import MenuDownIcon from "mdi-react/MenuDownIcon";
import MenuRightIcon from "mdi-react/MenuRightIcon";
import PlusIcon from "mdi-react/PlusIcon";
import {
	Button,
	TreeItemContent,
	type TreeItemContentRenderProps,
} from "react-aria-components";

import type { WikiTreeNode } from "./SidebarTree-types";
import { useWikiTreeAddChild } from "./useWikiTreeAddChild";

type WikiTreeItemContentProps = {
	node: WikiTreeNode;
	isActive: boolean;
	isSelected?: boolean;
	isMoving?: boolean;
	showAdd?: boolean;
	fullWidth?: boolean;
};

export function WikiTreeItemContent({
	node,
	isActive,
	isSelected = false,
	isMoving = false,
	showAdd = true,
	fullWidth = false,
}: WikiTreeItemContentProps) {
	const router = useRouter();
	const contentRef = useRef<HTMLDivElement>(null);
	const [showActions, setShowActions] = useState(false);
	const highlighted = isActive || isSelected;
	const onAddChild = useWikiTreeAddChild();

	const handlePrefetchStart = () => {
		if (!showAdd || isActive) return;
		schedulePageIntentPrefetch(node.id, () => {
			void router
				.preloadRoute({ to: "/page/$id", params: { id: node.id } })
				.catch(() => {});
		});
	};

	const handlePrefetchCancel = () => {
		cancelPageIntentPrefetch(node.id);
	};

	useEffect(() => {
		if ((isActive || isSelected) && contentRef.current) {
			contentRef.current.scrollIntoView({ block: "nearest" });
		}
	}, [isActive, isSelected]);

	return (
		<TreeItemContent>
			{({ hasChildItems, isExpanded }: TreeItemContentRenderProps) => (
				<div
					ref={contentRef}
					className={clsx(
						"flex h-8 grow cursor-pointer items-center overflow-hidden rounded-full p-1 text-base leading-4 text-fg-default",
						fullWidth ? "w-full" : "w-[226px]",
						"pl-[calc((var(--tree-item-level)-1)*16px)]",
						highlighted && "bg-[#e8f0fe] text-accent",
						!highlighted && "hover:bg-black/4",
						isMoving && "ring-2 ring-accent ring-inset",
					)}
					onMouseEnter={() => {
						setShowActions(true);
						handlePrefetchStart();
					}}
					onMouseLeave={() => {
						setShowActions(false);
						handlePrefetchCancel();
					}}
					onFocus={handlePrefetchStart}
					onBlur={handlePrefetchCancel}
				>
					{hasChildItems ? (
						<Button
							slot="chevron"
							aria-label="open"
							className={clsx(
								"m-[3px] shrink-0 border-0 bg-transparent p-0",
								highlighted && "text-accent",
							)}
						>
							{isExpanded ? <MenuDownIcon /> : <MenuRightIcon />}
						</Button>
					) : (
						<CircleSmallIcon className="m-[3px] shrink-0" />
					)}
					<div
						className="min-w-0 grow truncate leading-normal"
						title={node.label}
					>
						{node.label}
					</div>
					{showActions && showAdd && (
						<Button
							aria-label="add"
							className="ml-[3px] hidden shrink-0 cursor-pointer rounded-full border-0 bg-transparent p-0 hover:bg-black/8 sm:flex"
							onPress={() => onAddChild(node.id, node.parentFolderId)}
						>
							<PlusIcon />
						</Button>
					)}
				</div>
			)}
		</TreeItemContent>
	);
}
