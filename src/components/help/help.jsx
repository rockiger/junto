import { IconButton, Spinner } from "components/gsuite-components";
import { DialogModal } from "components/gsuite-components/modal/dialog-modal";
import {
	hasOpenOverlay,
	isEditableTarget,
	isEditorEditableTarget,
	isHelpModSlash,
	isHelpQuestionMark,
} from "lib/shortcuts/keyboard";
import HelpIcon from "mdi-react/HelpCircleOutlineIcon";
import React, { Suspense, useEffect, useState } from "react";

const HelpDialog = React.lazy(() => import("./help-dialog"));

export { Help };

export default function Help(_props) {
	const [isOpen, setIsOpen] = useState(false);

	useEffect(() => {
		function onKeyDown(event) {
			const question = isHelpQuestionMark(event);
			const chord = isHelpModSlash(event, isEditorEditableTarget(event.target));
			if (!question && !chord) return;
			if (question && isEditableTarget(event.target)) return;
			if (!isOpen && hasOpenOverlay()) return;

			event.preventDefault();
			event.stopPropagation();
			setIsOpen((open) => !open);
		}

		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [isOpen]);

	return (
		<>
			<IconButton
				id="HelpButton"
				ariaLabel="Show Help"
				onClick={toggle}
				selected={isOpen}
				tooltip="Show Help (?)"
			>
				<HelpIcon />
			</IconButton>
			{isOpen && (
				<DialogModal
					isOpen={isOpen}
					onOpenChange={(open) => {
						if (!open) setIsOpen(false);
					}}
					maxWidth="4xl"
					scrollableContent={false}
					className="h-[min(92dvh,48rem)]"
					title="Help"
				>
					<Suspense
						fallback={
							<div className="flex flex-1 items-center justify-center">
								<Spinner />
							</div>
						}
					>
						<HelpDialog />
					</Suspense>
				</DialogModal>
			)}
		</>
	);

	function toggle() {
		setIsOpen(!isOpen);
	}
}
