import { IconButton, Modal, Spinner } from "components/gsuite-components";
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
				className="hidden md:inline-flex"
				onClick={toggle}
				selected={isOpen}
				tooltip="Show Help (?)"
			>
				<HelpIcon />
			</IconButton>
			{isOpen && (
				<Modal
					onClose={() => setIsOpen(false)}
					isOpen={isOpen}
					fullHeight
					maxWidth="lg"
					title="Help"
				>
					<Suspense
						fallback={
							<div>
								<Spinner />
							</div>
						}
					>
						<HelpDialog isOpen={isOpen} setIsOpen={setIsOpen} />
					</Suspense>
				</Modal>
			)}
		</>
	);

	function toggle() {
		setIsOpen(!isOpen);
	}
}
