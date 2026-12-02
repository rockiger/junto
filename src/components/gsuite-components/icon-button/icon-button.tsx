import type { ReactNode } from "react";
import clsx from "clsx";
import {
	Button as AriaButton,
	type ButtonProps as AriaButtonProps,
} from "react-aria-components";

import { Tooltip } from "components/gsuite-components/tooltip";

const baseClass =
	"relative box-border size-10 min-w-0 cursor-pointer items-center justify-center overflow-visible rounded-full border border-transparent bg-transparent p-0.5 text-grey-700 outline-none transition-[color,background,transform] duration-200 [-webkit-tap-highlight-color:transparent] hover:bg-surface-alt hover:text-fg-default focus-visible:shadow-focus data-pressed:bg-[#e8f0fe] data-pressed:text-accent data-pressed:hover:bg-[#e8f0fe] data-pressed:hover:text-accent";

const selectedClass =
	"bg-[#e8f0fe] text-accent hover:bg-[#e8f0fe] hover:text-accent";

const DISPLAY_UTILITY_RE =
	/(?:^|\s)(?:hidden|block|inline-block|inline|flex|inline-flex|grid|inline-grid|contents|table)(?=\s|$)/;

/**
 * Prüft, ob `className` bereits eine unpräfixierte Tailwind-Display-Utility enthält.
 *
 * WAS: Erkennt Basis-Display-Klassen wie `hidden`, `flex`, `inline-flex` oder `block`.
 * WARUM: In Tailwind CSS v4 steht `.inline-flex` im Stylesheet nach `.hidden`, sodass
 *        `inline-flex` aus dem Default ein per `className` übergebenes `hidden` überschreiben würde.
 * WIE: Prüft per Regex auf eigenständige Display-Tokens (ohne Responsive-/State-Präfix).
 */
function hasDisplayClass(className?: string): boolean {
	return typeof className === "string" && DISPLAY_UTILITY_RE.test(className);
}

export interface IconButtonTriggerProps
	extends Omit<AriaButtonProps, "className" | "children"> {
	ariaLabel?: string;
	children: ReactNode;
	className?: string;
	selected?: boolean;
}

export function IconButtonTrigger({
	ariaLabel,
	children,
	className,
	selected,
	...rest
}: IconButtonTriggerProps) {
	return (
		<AriaButton
			{...rest}
			aria-label={ariaLabel}
			className={({ isPressed }) =>
				clsx(
					!hasDisplayClass(className) && "inline-flex",
					baseClass,
					(selected || isPressed) && selectedClass,
					className,
				)
			}
		>
			<span className="inline-flex leading-none">{children}</span>
		</AriaButton>
	);
}

export interface IconButtonProps extends IconButtonTriggerProps {
	tooltip?: string;
}

export function IconButton({ tooltip, ...rest }: IconButtonProps) {
	return (
		<Tooltip content={tooltip}>
			<IconButtonTrigger {...rest} />
		</Tooltip>
	);
}

export default IconButton;
