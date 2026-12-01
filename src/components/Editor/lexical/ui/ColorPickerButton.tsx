/**
 * Wiederverwendbares Farbauswahl-Pattern für Toolbar-Aktionen (Textfarbe & Textmarker).
 *
 * Was: Rendert einen Toolbar-Trigger mit aktivem Farbbalken sowie ein React-Aria-Popover
 * mit 3×3-Farbfeld-Raster und Reset-Aktion („Standard / Entfernen“).
 * Warum: Textfarbe und Textmarker nutzen exakt dasselbe Bedienmuster – ein gemeinsames
 * Pattern sorgt für konsistente Barrierefreiheit, Keyboard-Steuerung und visuelle Ruhe.
 * Wie: Verhindert per `onMouseDown={(e) => e.preventDefault()}` den Verlust der
 * Lexical-Textauswahl beim Öffnen und Auswählen und ruft `onSelectColor(hex | null)` auf.
 */

import clsx from "clsx";
import { Tooltip } from "components/gsuite-components/tooltip";
import CheckIcon from "mdi-react/CheckIcon";
import FormatColorResetIcon from "mdi-react/FormatColorResetIcon";
import { type MouseEvent, type ReactNode, useState } from "react";
import {
	Button,
	Dialog,
	DialogTrigger,
	Popover,
	ToggleButton,
	type ToggleButtonRenderProps,
} from "react-aria-components";
import {
	normalizeColorValue,
	type TextColorOption,
} from "../lib/textColors";

export interface ColorPickerButtonProps {
	/** Aktuell in der Auswahl gesetzte CSS-Farbe (leer, wenn Standard). */
	activeColor: string;
	/** Kuratierte Farboptionen für das Swatch-Grid. */
	colors: readonly TextColorOption[];
	/** Icon im Toolbar-Button (z. B. `A` oder Textmarker). */
	icon: ReactNode;
	/** Fallback-Farbe für den Farbbalken, wenn keine benutzerdefinierte Farbe aktiv ist. */
	indicatorFallback: string;
	/** Beschriftung für Tooltip, `aria-label` und Dialog-Header. */
	label: string;
	/** Stil-Variante der Farbfelder: `text` zeigt ein „A“, `highlight` eine Marker-Fläche. */
	mode: "text" | "highlight";
	/** Callback bei Auswahl einer Farbe oder `null` zum Zurücksetzen auf Standard. */
	onSelectColor: (color: string | null) => void;
	/** Beschriftung des Zurücksetzen-Buttons (z. B. „Default color“ / „No highlight“). */
	resetLabel: string;
	/** Optionale ClassName-Funktion passend zu den übrigen Toolbar-Buttons. */
	triggerClassName: (props: ToggleButtonRenderProps) => string;
}

/**
 * Verhindert Fokusverlust im Lexical-Editor beim Mausklick auf Toolbar-/Popover-Buttons.
 *
 * Was: Ruft `event.preventDefault()` auf `mousedown` auf.
 * Warum: Ohne dies kollabiert oder verliert der Browser die Textauswahl im
 * `ContentEditable`, bevor `$patchStyleText` ausgeführt werden kann.
 */
function preserveEditorSelection(event: MouseEvent) {
	event.preventDefault();
}

/**
 * Toolbar-Button mit ausklappbarem Swatch-Popover für Textfarbe oder Textmarker.
 *
 * Was: Zeigt die aktive Farbe als schmalen Balken unter dem Icon und öffnet beim
 * Klicken ein kompaktes 3×3-Farbgrid inkl. Reset-Schaltfläche.
 * Warum: Ermöglicht schnelle 1-Klick-Formatierung mit klarer Rückmeldung, welche
 * Farbe an der Cursorposition aktiv ist.
 * Wie: Kontrolliert den Popover-Status über React Arias `DialogTrigger` und schließt
 * das Popover unmittelbar nach einer Auswahl.
 */
export function ColorPickerButton({
	activeColor,
	colors,
	icon,
	indicatorFallback,
	label,
	mode,
	onSelectColor,
	resetLabel,
	triggerClassName,
}: ColorPickerButtonProps) {
	const [isOpen, setIsOpen] = useState(false);
	const normalizedActive = normalizeColorValue(activeColor);
	const hasCustomColor = normalizedActive.length > 0;
	const barColor = hasCustomColor ? normalizedActive : indicatorFallback;

	const handleSelect = (color: string | null) => {
		onSelectColor(color);
		setIsOpen(false);
	};

	return (
		<DialogTrigger isOpen={isOpen} onOpenChange={setIsOpen}>
			<Tooltip content={label}>
				<ToggleButton
					aria-label={label}
					className={triggerClassName}
					isSelected={isOpen || hasCustomColor}
					onMouseDown={preserveEditorSelection}
				>
					<span className="flex flex-col items-center justify-center leading-none">
						{icon}
						<span
							aria-hidden="true"
							className={clsx(
								"mt-px h-[3px] w-3.5 rounded-full transition-colors",
								!hasCustomColor &&
									mode === "highlight" &&
									"border border-edge-strong",
							)}
							style={{ backgroundColor: barColor }}
						/>
					</span>
				</ToggleButton>
			</Tooltip>
			<Popover
				className="z-1000 w-44 rounded-lg border border-edge bg-surface-paper p-2.5 shadow-lg outline-none"
				offset={6}
				placement="bottom start"
			>
				<Dialog aria-label={label} className="outline-none">
					<div className="mb-2 flex items-center justify-between px-0.5">
						<span className="text-xs font-semibold text-fg-muted">{label}</span>
					</div>
					<div
						className="grid grid-cols-3 gap-1.5"
						role="group"
						aria-label={`${label} palette`}
					>
						{colors.map((option) => {
							const isSelected =
								normalizedActive === normalizeColorValue(option.value);
							return (
								<Button
									key={option.value}
									aria-label={option.label}
									aria-pressed={isSelected}
									className={clsx(
										"relative flex h-8 w-full cursor-pointer items-center justify-center rounded-md border text-xs font-bold outline-none transition-transform duration-100 hover:scale-105 data-focus-visible:shadow-focus",
										isSelected
											? "border-accent ring-2 ring-accent/30"
											: "border-edge hover:border-edge-strong",
									)}
									onMouseDown={preserveEditorSelection}
									onPress={() => handleSelect(option.value)}
									style={
										mode === "highlight"
											? { backgroundColor: option.value, color: "#202124" }
											: { backgroundColor: "#ffffff", color: option.value }
									}
									type="button"
								>
									{mode === "text" ? (
										<span className="flex items-center gap-0.5 text-sm font-semibold">
											A
											{isSelected && (
												<CheckIcon className="size-3.5 shrink-0" />
											)}
										</span>
									) : isSelected ? (
										<CheckIcon className="size-4 shrink-0 text-heading" />
									) : (
										<span
											aria-hidden="true"
											className="text-xs font-medium text-heading/70"
										>
											Aa
										</span>
									)}
								</Button>
							);
						})}
					</div>
					<div className="mt-2 border-t border-edge pt-2">
						<Button
							className={clsx(
								"flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-fg-default outline-none transition-colors hover:bg-surface-hover data-focus-visible:shadow-focus",
								!hasCustomColor && "bg-surface-alt text-fg-muted",
							)}
							onMouseDown={preserveEditorSelection}
							onPress={() => handleSelect(null)}
							type="button"
						>
							<FormatColorResetIcon className="size-4 shrink-0" />
							<span>{resetLabel}</span>
						</Button>
					</div>
				</Dialog>
			</Popover>
		</DialogTrigger>
	);
}
