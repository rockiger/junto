/**
 * Imperatives Modal zum Einfügen oder Bearbeiten einer Embed-URL.
 *
 * Was: Öffnet einen React-Aria-Dialog (`DialogModal`) mit URL-Eingabefeld,
 * Live-Anbieter-Erkennung und Hinweis auf alle unterstützten Plattformen.
 * Warum: Bietet eine einheitliche, geführte Eingabe aus Toolbar, `/embed`-Slash-Menü,
 * `+`-Block-Picker und der Bearbeiten-Aktion bestehender Embed-Karten.
 * Wie: Orientiert sich exakt am imperativen `forwardRef`-Muster von `ImageUrlModal`
 * (`show(initialUrl?) => Promise<string>`).
 */

import { DialogModal } from "components/gsuite-components/modal/dialog-modal";
import CheckIcon from "mdi-react/CheckIcon";
import {
	type FormEvent,
	forwardRef,
	useCallback,
	useImperativeHandle,
	useRef,
	useState,
} from "react";
import { Button, Form, Input, Label, TextField } from "react-aria-components";
import {
	parseEmbedUrl,
	SUPPORTED_EMBED_PROVIDERS,
} from "./lib/embedProviders";

const fieldClassName =
	"rounded-md border border-edge-strong bg-surface-paper px-3 py-2 text-fg-default placeholder:text-search-placeholder outline-none data-focus-visible:shadow-focus";

export interface EmbedUrlModalHandle {
	/** Öffnet den Dialog (optional mit vorbelegter URL) und liefert die bestätigte URL. */
	show: (initialUrl?: string) => Promise<string>;
}

/**
 * Verwaltet Öffnungszustand, Eingabewert und Promise-Auflösung des Embed-URL-Dialogs.
 */
function useEmbedUrlModal() {
	const [isOpen, setIsOpen] = useState(false);
	const [url, setUrl] = useState("");
	const [isEditing, setIsEditing] = useState(false);
	const promiseRef = useRef<{
		reject?: () => void;
		resolve?: (value: string) => void;
	}>({});

	const reset = useCallback(() => {
		setIsOpen(false);
		setUrl("");
		setIsEditing(false);
	}, []);

	const show = useCallback((initialUrl = "") => {
		return new Promise<string>((resolve, reject) => {
			promiseRef.current = { reject, resolve };
			setUrl(initialUrl);
			setIsEditing(initialUrl.trim().length > 0);
			setIsOpen(true);
		});
	}, []);

	const cancel = useCallback(() => {
		reset();
		promiseRef.current.reject?.();
		promiseRef.current = {};
	}, [reset]);

	const submit = useCallback(
		(event: FormEvent<HTMLFormElement>) => {
			event.preventDefault();
			const parsed = parseEmbedUrl(url);
			if (!parsed) return;
			reset();
			promiseRef.current.resolve?.(parsed.originalUrl);
			promiseRef.current = {};
		},
		[reset, url],
	);

	return {
		cancel,
		isEditing,
		isOpen,
		setUrl,
		show,
		submit,
		url,
	};
}

/**
 * Dialog zum Einfügen oder Aktualisieren einer unterstützten Embed-URL.
 */
export const EmbedUrlModal = forwardRef<EmbedUrlModalHandle>(
	function EmbedUrlModal(_props, ref) {
		const { cancel, isEditing, isOpen, setUrl, show, submit, url } =
			useEmbedUrlModal();

		useImperativeHandle(ref, () => ({ show }), [show]);

		if (!isOpen) return null;

		const trimmed = url.trim();
		const detected = trimmed ? parseEmbedUrl(trimmed) : null;
		const showUnsupportedHint = trimmed.length > 0 && detected === null;

		return (
			<DialogModal
				contentClassName="px-0 pb-0"
				isDismissable={false}
				isOpen={isOpen}
				maxWidth="md"
				onClose={cancel}
				title={isEditing ? "Edit embed URL" : "Embed web content"}
			>
				<Form className="flex flex-col gap-5" onSubmit={submit}>
					<div className="flex flex-col gap-2">
						<TextField
							autoFocus
							className="flex flex-col gap-1"
							isRequired
							name="embedUrl"
							onChange={setUrl}
							type="url"
							value={url}
						>
							<Label className="text-sm font-semibold text-text-default">
								Content URL
							</Label>
							<Input
								className={fieldClassName}
								placeholder="https://www.youtube.com/watch?v=..."
							/>
						</TextField>

						{detected ? (
							<div className="inline-flex items-center gap-1.5 text-xs font-medium text-green-700">
								<CheckIcon className="size-4 shrink-0" />
								<span>Detected: {detected.providerLabel}</span>
							</div>
						) : showUnsupportedHint ? (
							<p className="m-0 text-xs text-danger-dark">
								URL not recognized. Supported:{" "}
								{SUPPORTED_EMBED_PROVIDERS.join(", ")}.
							</p>
						) : (
							<p className="m-0 text-xs text-fg-muted">
								Supported: {SUPPORTED_EMBED_PROVIDERS.join(", ")}.
							</p>
						)}
					</div>

					<div className="flex justify-end gap-3">
						<Button
							className="rounded-full bg-transparent px-6 py-2 text-sm font-semibold capitalize text-accent-dark outline-none transition-colors duration-200 hover:bg-icon-blue-lighter data-focus-visible:shadow-focus"
							onPress={cancel}
							type="button"
						>
							Cancel
						</Button>
						<Button
							className="rounded-full bg-icon-blue px-6 py-2 text-sm font-semibold capitalize text-on-accent outline-none disabled:opacity-50 data-focus-visible:shadow-focus"
							isDisabled={!detected}
							type="submit"
						>
							{isEditing ? "Save" : "Embed"}
						</Button>
					</div>
				</Form>
			</DialogModal>
		);
	},
);
