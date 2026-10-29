import { useArchiveMenuEntry } from "components/archive/archive-menu-entry"; //! rename
import { ButtonMenu } from "components/ButtonMenu";
import { useHistoryMenu } from "components/history/history";
import { PageWidthPicker } from "components/pageWidth/PageWidthPicker";
import DotsVerticalIcon from "mdi-react/DotsVerticalIcon";
import { useShareMenuItem } from "./ShareMenuItem";
import { useMovePageMenuItem } from "./useMovePageMenuItem";

export function PageMenu({ canEdit, fileId, onPageWidthChange, pageWidth }) {
	const archiveMenuEntry = useArchiveMenuEntry({ fileId });
	const { ArchiveAlert } = archiveMenuEntry;
	const historyItem = useHistoryMenu({ fileId });
	const { HistoryModal } = historyItem;
	const shareButton = useShareMenuItem({ fileId });
	const movePage = useMovePageMenuItem(fileId);

	const items = canEdit
		? [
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

	return (
		<>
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
			{canEdit && movePage.dialog}
		</>
	);
}
