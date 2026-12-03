/**
 * Dialog zur Verbindung externer KI-Clients mit dem Fulcrum MCP-Server.
 *
 * WAS: Öffnet `ConnectAIContent` in einem `DialogModal` aus dem Desktop-Header.
 * WARUM: Hält den schnellen 1-Klick-Zugang im Desktop-Header bereit, während
 *        derselbe Inhalt ohne Duplikate im Hilfe-Dialog wiederverwendet wird.
 * WIE: Delegiert den eigentlichen Dialoginhalt an `ConnectAIContent`.
 */

import { DialogModal } from "components/gsuite-components/modal/dialog-modal";
import { ConnectAIContent } from "./ConnectAIContent";

export interface ConnectAIDialogProps {
	isOpen: boolean;
	onClose: () => void;
}

/**
 * Modal-Wrapper für den "Connect AI"-Dialog auf Basis von `DialogModal`.
 */
export default function ConnectAIDialog({
	isOpen,
	onClose,
}: ConnectAIDialogProps) {
	return (
		<DialogModal
			isOpen={isOpen}
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			title="Connect AI"
			maxWidth="xl"
		>
			<ConnectAIContent />
		</DialogModal>
	);
}
