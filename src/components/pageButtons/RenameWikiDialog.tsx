/**
 * Dialog zum Umbenennen eines Wikis (ohne „My Wiki“).
 *
 * Was: Zeigt ein modales Formular mit vorausgefülltem Wiki-Namen, Validierung
 * und Lade-/Fehlerzustand, um ein Wiki umzubenennen.
 * Warum: Das Umbenennen eines Wikis ändert auch den Google-Drive-Ordnernamen
 * für alle Teammitglieder und soll daher bewusst über einen Dialog statt
 * versehentlich inline passieren.
 * Wie: Nutzt `DialogModal` und React-Aria-Formular-Primitives, validiert die
 * Eingabe live mit `validateWikiName` und ruft bei Submit `executeWikiRename`
 * auf.
 */

import { Button as ActionButton } from "components/gsuite-components/button";
import { DialogModal } from "components/gsuite-components/modal/dialog-modal";
import {
	executeWikiRename,
	type RenamableWikiTarget,
	renameWikiErrorMessage,
	validateWikiName,
	wikiNameValidationMessage,
} from "lib/pages/renameWiki";
import { type FormEvent, useState } from "react";
import { Form, Input, Label, TextField } from "react-aria-components";

export type RenameWikiDialogProps = {
	target: RenamableWikiTarget | null;
	onClose: () => void;
};

const inputClassName =
	"w-full rounded-md border border-edge-strong bg-surface-paper px-3 py-2 text-fg-default placeholder:text-search-placeholder outline-none data-focus-visible:shadow-focus";

/**
 * Modaler Wrapper für das Wiki-Rename-Formular.
 *
 * Was: Öffnet das `DialogModal`, sobald ein `target` übergeben ist.
 * Warum: Durch das Keying von `RenameWikiForm` auf `target.overviewFile.id`
 * wird der Formularzustand beim Öffnen für ein anderes Wiki sauber zurückgesetzt.
 * Wie: Rendert `RenameWikiForm` innerhalb von `DialogModal`.
 */
export function RenameWikiDialog({ target, onClose }: RenameWikiDialogProps) {
	return (
		<DialogModal
			isOpen={target != null}
			maxWidth="md"
			onClose={onClose}
			title="Rename wiki"
		>
			{target ? (
				<RenameWikiForm
					key={`${target.overviewFile.id}:${target.currentName}`}
					onClose={onClose}
					target={target}
				/>
			) : null}
		</DialogModal>
	);
}

function RenameWikiForm({
	target,
	onClose,
}: {
	target: RenamableWikiTarget;
	onClose: () => void;
}) {
	const [name, setName] = useState(target.currentName);
	const [error, setError] = useState<string | null>(null);
	const [isRenaming, setIsRenaming] = useState(false);

	const validation = validateWikiName(name);
	const validationError =
		name !== target.currentName ? wikiNameValidationMessage(validation) : null;
	const isUnchanged = validation.ok && validation.name === target.currentName;
	const canSubmit = validation.ok && !isUnchanged && !isRenaming;

	const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (!canSubmit) {
			return;
		}
		setIsRenaming(true);
		setError(null);
		try {
			await executeWikiRename(target, name);
			onClose();
		} catch (caught) {
			console.error(caught);
			setError(renameWikiErrorMessage(caught));
			setIsRenaming(false);
		}
	};

	return (
		<Form className="flex flex-col gap-4" onSubmit={handleSubmit}>
			<p className="text-sm leading-relaxed text-fg-muted">
				This also renames the wiki folder in Google Drive for everyone with
				access.
			</p>

			<TextField
				autoFocus
				className="flex flex-col gap-1"
				isDisabled={isRenaming}
				isInvalid={Boolean(validationError)}
				name="wikiName"
				onChange={(nextValue) => {
					setName(nextValue);
					if (error) {
						setError(null);
					}
				}}
				value={name}
			>
				<Label className="text-sm font-medium text-heading">Wiki name</Label>
				<Input className={inputClassName} />
			</TextField>

			{(validationError || error) && (
				<p className="text-sm text-danger" role="alert">
					{validationError ?? error}
				</p>
			)}

			<div className="flex justify-end gap-2 pt-1">
				<ActionButton
					isDisabled={isRenaming}
					onPress={onClose}
					variant="secondary"
				>
					Cancel
				</ActionButton>
				<ActionButton
					isDisabled={!canSubmit}
					isPending={isRenaming}
					type="submit"
					variant="primary"
				>
					Rename
				</ActionButton>
			</div>
		</Form>
	);
}
