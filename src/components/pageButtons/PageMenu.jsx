import clsx from "clsx";
import { useArchiveMenuEntry } from "components/archive/archive-menu-entry"; //! rename
import { ButtonMenu } from "components/ButtonMenu";
import { useHistoryMenu } from "components/history/history";
import {
	PAGE_WIDTH_FULL,
	PAGE_WIDTH_READABLE,
	PAGE_WIDTH_WIDE,
} from "lib/pageWidth";
import DotsVerticalIcon from "mdi-react/DotsVerticalIcon";
import { ToggleButton, ToggleButtonGroup } from "react-aria-components";
import { useShareMenuItem } from "./ShareMenuItem";

const PAGE_WIDTH_ITEMS = [
	{ name: "Readable", width: PAGE_WIDTH_READABLE, columnWidth: 4, columnX: 10 },
	{ name: "Wide", width: PAGE_WIDTH_WIDE, columnWidth: 8, columnX: 8 },
	{ name: "Full", width: PAGE_WIDTH_FULL, columnWidth: 12, columnX: 6 },
];

function PageWidthIcon({ columnWidth, columnX }) {
	return (
		<svg
			aria-hidden="true"
			fill="none"
			height="20"
			viewBox="0 0 24 24"
			width="20"
		>
			<rect
				height="16"
				rx="1.5"
				stroke="currentColor"
				strokeWidth="2"
				width="16"
				x="4"
				y="4"
			/>
			<rect
				fill="currentColor"
				height="10"
				rx="0.5"
				width={columnWidth}
				x={columnX}
				y="7"
			/>
		</svg>
	);
}

function PageWidthPicker({ onPageWidthChange, pageWidth }) {
	const selected = PAGE_WIDTH_ITEMS.find((item) => item.width === pageWidth);

	return (
		<div className="flex w-full flex-col gap-1.5 px-3 py-2">
			<ToggleButtonGroup
				aria-label="Page width"
				className="flex w-full overflow-hidden rounded border border-edge-strong"
				disallowEmptySelection
				selectedKeys={new Set([pageWidth])}
				selectionMode="single"
				onSelectionChange={(keys) => {
					if (keys === "all") return;
					const next = [...keys][0];
					if (next != null) onPageWidthChange(next);
				}}
			>
				{PAGE_WIDTH_ITEMS.map((item) => (
					<ToggleButton
						key={item.width}
						aria-label={item.name}
						className={({ isPressed, isSelected }) =>
							clsx(
								"flex h-9 min-w-8 flex-1 cursor-pointer items-center justify-center border-r border-edge-strong outline-none last:border-r-0 focus-visible:shadow-focus",
								isSelected
									? "bg-[#e8f0fe] text-accent"
									: "text-grey-700 hover:bg-surface-alt",
								isPressed && !isSelected && "bg-surface-hover",
							)
						}
						id={item.width}
					>
						<PageWidthIcon
							columnWidth={item.columnWidth}
							columnX={item.columnX}
						/>
					</ToggleButton>
				))}
			</ToggleButtonGroup>
			<span className="text-center text-xs text-fg-muted">
				{selected?.name}
			</span>
		</div>
	);
}

export function PageMenu({ canEdit, fileId, onPageWidthChange, pageWidth }) {
	const archiveMenuEntry = useArchiveMenuEntry({ fileId });
	const { ArchiveAlert } = archiveMenuEntry;
	const historyItem = useHistoryMenu({ fileId });
	const { HistoryModal } = historyItem;
	const shareButton = useShareMenuItem({ fileId });

	const items = canEdit
		? [
				{
					key: 1,
					name: archiveMenuEntry.title,
					handler: archiveMenuEntry.handler,
					icon: archiveMenuEntry.icon,
				},
				{
					key: 2,
					name: historyItem.title,
					handler: historyItem.handler,
					icon: historyItem.icon,
				},
				{
					key: 3,
					name: shareButton.title,
					handler: shareButton.handler,
					icon: shareButton.icon,
				},
			]
		: [];

	return (
		<ButtonMenu
			header={
				<PageWidthPicker
					onPageWidthChange={onPageWidthChange}
					pageWidth={pageWidth}
				/>
			}
			items={items}
		>
			<DotsVerticalIcon />
			{ArchiveAlert && <ArchiveAlert />}
			{HistoryModal && <HistoryModal />}
		</ButtonMenu>
	);
}
