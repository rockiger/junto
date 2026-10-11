/**
 * Gemeinsame Breitenauswahl für das Seitenmenü und die Schaltfläche am Block.
 * Die Icons zeigen dieselbe Seite mit einer immer breiteren Textspalte.
 */
import clsx from "clsx"
import {
	PAGE_WIDTH_FULL,
	PAGE_WIDTH_READABLE,
	PAGE_WIDTH_WIDE,
	type PageWidth,
} from "lib/pageWidth"
import { ToggleButton, ToggleButtonGroup } from "react-aria-components"

const PAGE_WIDTH_ITEMS: {
	columnWidth: number
	columnX: number
	name: string
	width: PageWidth
}[] = [
		{
			columnWidth: 4,
			columnX: 10,
			name: "Readable",
			width: PAGE_WIDTH_READABLE,
		},
		{ columnWidth: 8, columnX: 8, name: "Wide", width: PAGE_WIDTH_WIDE },
		{ columnWidth: 12, columnX: 6, name: "Full", width: PAGE_WIDTH_FULL },
	]

export function PageWidthIcon({
	columnWidth,
	columnX,
	size = 20,
}: {
	columnWidth: number
	columnX: number
	size?: number
}) {
	return (
		<svg
			aria-hidden="true"
			fill="none"
			height={size}
			viewBox="0 0 24 24"
			width={size}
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
	)
}

export function pageWidthIconProps(width: PageWidth) {
	const item = PAGE_WIDTH_ITEMS.find((entry) => entry.width === width)
	return item ?? PAGE_WIDTH_ITEMS[0]
}

export function PageWidthPicker({
	groupLabel = "Page width",
	onPageWidthChange,
	pageWidth,
}: {
	groupLabel?: string
	onPageWidthChange: (pageWidth: PageWidth) => void
	pageWidth: PageWidth
}) {
	const selected = PAGE_WIDTH_ITEMS.find((item) => item.width === pageWidth)

	return (
		<div className="flex w-full flex-col gap-1.5 px-3 py-2">
			<ToggleButtonGroup
				aria-label={groupLabel}
				className="flex w-full overflow-hidden rounded border border-edge-strong"
				disallowEmptySelection
				selectedKeys={new Set([pageWidth])}
				selectionMode="single"
				onSelectionChange={(keys) => {
					const next = [...keys][0]
					if (typeof next === "string") onPageWidthChange(next as PageWidth)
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
		</div>
	)
}
