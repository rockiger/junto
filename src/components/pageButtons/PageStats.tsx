/**
 * Read-only page statistics footer rendered at the bottom of the page menu.
 *
 * What: Displays "Last edited", "Created", and "Words" as a compact metadata
 * block.
 * Why: Gives authors and readers quick context about a page while clearly
 * distinguishing passive info from clickable menu actions above it.
 * How: Renders a semantic `<dl>` on a subtly tinted surface with smaller muted
 * typography, no hover states, and `<time>` tooltips for exact timestamps.
 */
import {
	formatStatDate,
	formatStatDateTime,
	formatWordCount,
} from "./page-stats-helper";

export interface PageStatsProps {
	createdTime?: string;
	modifiedTime?: string;
	wordCount: number;
}

/**
 * Renders the passive statistics footer for the page menu popover.
 *
 * What: Shows last edited date, creation date, and word count in three rows.
 * Why: Placed outside the ARIA `Menu` in `ButtonMenu`'s footer slot so it is
 * neither focusable as a menu item nor visually mistaken for an action.
 * How: Uses a two-column `<dl>` with muted labels and right-aligned tabular
 * values on `bg-grey-50`.
 */
export function PageStats({
	createdTime,
	modifiedTime,
	wordCount,
}: PageStatsProps) {
	const editedLabel = formatStatDate(modifiedTime);
	const editedTooltip = formatStatDateTime(modifiedTime);
	const createdLabel = formatStatDate(createdTime);
	const createdTooltip = formatStatDateTime(createdTime);

	return (
		<dl
			aria-label="Page statistics"
			className="min-w-[216px] cursor-default space-y-1.5 bg-grey-50 px-3 py-2.5 text-xs text-fg-muted"
		>
			<div className="flex items-baseline justify-between gap-4">
				<dt className="shrink-0">Last edited</dt>
				<dd className="text-right font-medium text-fg-default/80 tabular-nums">
					{modifiedTime && editedTooltip ? (
						<time dateTime={modifiedTime} title={editedTooltip}>
							{editedLabel}
						</time>
					) : (
						editedLabel
					)}
				</dd>
			</div>
			<div className="flex items-baseline justify-between gap-4">
				<dt className="shrink-0">Created</dt>
				<dd className="text-right font-medium text-fg-default/80 tabular-nums">
					{createdTime && createdTooltip ? (
						<time dateTime={createdTime} title={createdTooltip}>
							{createdLabel}
						</time>
					) : (
						createdLabel
					)}
				</dd>
			</div>
			<div className="flex items-baseline justify-between gap-4">
				<dt className="shrink-0">Words</dt>
				<dd className="text-right font-medium text-fg-default/80 tabular-nums">
					{formatWordCount(wordCount)}
				</dd>
			</div>
		</dl>
	);
}
