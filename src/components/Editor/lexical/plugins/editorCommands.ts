import { createCommand, type LexicalCommand } from "lexical";

/** Opens the same link dialog as the toolbar link button. */
export const OPEN_LINK_DIALOG_COMMAND: LexicalCommand<void> = createCommand(
	"OPEN_LINK_DIALOG_COMMAND",
);
