import { useArchiveMenuEntry } from "components/archive/archive-menu-entry"; //! rename
import { ButtonMenu } from "components/ButtonMenu";
import { useHistoryMenu } from "components/history/history";
import { PageWidthPicker } from "components/pageWidth/PageWidthPicker";
import { useFileTree } from "lib/query/files-queries";
import DotsVerticalIcon from "mdi-react/DotsVerticalIcon";
import { useState } from "react";
import { PageStats } from "./PageStats";
import { useShareMenuItem } from "./ShareMenuItem";
import { useMovePageMenuItem } from "./useMovePageMenuItem";
import { useRenameWikiMenuItem } from "./useRenameWikiMenuItem";

/**
 * Page overflow menu containing page width controls, page actions, and a
 * read-only statistics footer.
 *
 * What: Combines `PageWidthPicker` (header), edit actions (items), and
 * `PageStats` (footer) inside `ButtonMenu`.
 * Why: Surfaces page metadata (last edited, created, word count) without
 * crowding the page header or mixing info rows into clickable menu items.
 * How: Reads timestamps from `useFileTree()` and refreshes the word count
 * lazily via `getWordCount` whenever the menu opens.
 */
export function PageMenu({
	canEdit,
	fileId,
	getWordCount,
	onPageWidthChange,
	pageWidth,
}) {
	const { data: files = [] } = useFileTree();
	const [wordCount, setWordCount] = useState(() => getWordCount?.() ?? 0);
	const archiveMenuEntry = useArchiveMenuEntry({ fileId });
	const { ArchiveAlert } = archiveMenuEntry;
	const historyItem = useHistoryMenu({ fileId });
	const { HistoryModal } = historyItem;
	const shareButton = useShareMenuItem({ fileId });
	const movePage = useMovePageMenuItem(fileId);
	const renameWiki = useRenameWikiMenuItem(fileId);

	const currentFile = files.find((file) => file.id === fileId);

	const items = canEdit
		? [
				renameWiki.item,
				movePage.item,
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
			].filter(Boolean)
		: [];

	const handleOpenChange = (open) => {
		if (open && getWordCount) {
			setWordCount(getWordCount());
		}
	};

	return (
		<>
			<ButtonMenu
				footer={
					<PageStats
						createdTime={currentFile?.createdTime}
						modifiedTime={currentFile?.modifiedTime}
						wordCount={wordCount}
					/>
				}
				header={
					<PageWidthPicker
						onPageWidthChange={onPageWidthChange}
						pageWidth={pageWidth}
					/>
				}
				items={items}
				onOpenChange={handleOpenChange}
			>
				<DotsVerticalIcon />
			</ButtonMenu>
			{ArchiveAlert && <ArchiveAlert />}
			{HistoryModal && <HistoryModal />}
			{canEdit && movePage.dialog}
			{canEdit && renameWiki.dialog}
		</>
	);
}
