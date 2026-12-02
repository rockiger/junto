/**
 * Feature-discovery hint UI component for Fulcrum.
 *
 * Renders an unobtrusive pulsing indicator on UI elements for unread hints,
 * displays a React Aria Popover explaining the feature when clicked, and
 * persists dismissed hints in Zustand (localStorage) and Google Drive's
 * hidden `appDataFolder/hints.json`.
 */

import { updateAppDataFile } from "lib/gdrive";
import CloseIcon from "mdi-react/CloseIcon";
import { type ReactNode, useState } from "react";
import {
	Button,
	Dialog,
	DialogTrigger,
	OverlayArrow,
	Popover,
} from "react-aria-components";
import logo from "static/logo_48.svg";
import { setAppState, useAppStore } from "store/app-store";
import s from "./hint.module.scss";
import {
	emptyHint,
	hintMap2HintMapAppConfig,
	makeHintRead,
	showHint,
} from "./hint-helpers";

export * from "./hint-helpers";

interface Props {
	children: ReactNode;
	/** Identifier of the hint within its scope (e.g. `"edit_page"`). */
	id: string;
	/** Optional callback fired whenever the hint popover opens or closes. */
	onOpenChange?: (isOpen: boolean) => void;
	/** Area of the app where the hint belongs (e.g. `"dashboard"`, `"wiki_page"`). */
	scope: string;
}

/**
 * Wraps a target UI element and displays a pulsing hint indicator when this hint
 * is the highest-priority unread hint in its scope.
 *
 * Uses a pointer-events-transparent overlay so the wrapped control stays clickable,
 * while clicking the pulsing dot opens a React Aria Popover with a dismiss button
 * that marks the hint read locally and in Google Drive `appDataFolder`.
 */
export const Hint = ({ children, id, onOpenChange, scope }: Props) => {
	const hints = useAppStore((state) => state.hints);
	const hintCounter = useAppStore((state) => state.hintCounter);
	const hintsFileId = useAppStore((state) => state.hintsFileId);
	const [isOpen, setIsOpen] = useState(false);

	const scopedHints = hints[scope];
	const show = showHint(id, scopedHints, hintCounter);
	const hint = scopedHints?.[id] ?? emptyHint();
	const { message, title } = hint;

	/**
	 * Updates local popover open state and notifies optional listeners (e.g. floating
	 * hover menus that must stay pinned while the popover is open).
	 */
	const handleOpenChange = (open: boolean) => {
		setIsOpen(open);
		onOpenChange?.(open);
	};

	/**
	 * Marks the current hint as read in Zustand and persists the compact read-state
	 * map to Google Drive `appDataFolder/hints.json` without blocking the UI.
	 */
	const onDismissHint = () => {
		handleOpenChange(false);
		const newHints = makeHintRead(hints, id, scope);
		setAppState({
			hints: newHints,
			hintCounter: hintCounter + 1,
		});
		if (hintsFileId) {
			void updateAppDataFile(
				hintsFileId,
				hintMap2HintMapAppConfig(newHints),
			).catch((error) => {
				console.error("Failed to persist hint state to Google Drive", error);
			});
		}
	};

	return (
		<div className={s.hint__wrapper_outer}>
			{children}
			{show && (
				<div className={s.hint__wrapper_inner}>
					<DialogTrigger isOpen={isOpen} onOpenChange={handleOpenChange}>
						<Button
							aria-label={`Show hint: ${title}`}
							className={s.hint}
							type="button"
						/>
						<Popover
							className="group z-1000 max-w-sm min-w-56 rounded-lg bg-grey-700/95 text-white shadow-lg outline-none"
							offset={8}
							placement="bottom"
						>
							<OverlayArrow>
								<svg
									aria-hidden="true"
									className="block fill-grey-700/95 group-data-[placement=bottom]:rotate-180 group-data-[placement=left]:-rotate-90 group-data-[placement=right]:rotate-90"
									height={12}
									viewBox="0 0 12 12"
									width={12}
								>
									<path d="M0 0 L6 6 L12 0" />
								</svg>
							</OverlayArrow>
							<Dialog
								aria-label={title || "Hint"}
								className="relative p-3.5 outline-none"
							>
								<Button
									aria-label="Dismiss hint"
									className="absolute top-2 right-2 inline-flex size-6 cursor-pointer items-center justify-center rounded-full text-white/80 outline-none transition-colors hover:bg-white/15 hover:text-white focus-visible:ring-2 focus-visible:ring-white/70"
									onPress={onDismissHint}
									type="button"
								>
									<CloseIcon size={16} />
								</Button>
								<div className="flex items-start gap-3 pr-6">
									<img
										alt=""
										aria-hidden="true"
										className="mt-0.5 size-8 shrink-0"
										src={logo}
									/>
									<div className="min-w-0 text-sm">
										<div className="mb-1 font-semibold">{title}</div>
										<p className="m-0 leading-snug text-white/90">{message}</p>
									</div>
								</div>
							</Dialog>
						</Popover>
					</DialogTrigger>
				</div>
			)}
		</div>
	);
};
