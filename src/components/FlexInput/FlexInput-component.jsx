import React from "react";

/**
 * Renders a content-sized text input that stays bounded by its container.
 *
 * What: Wraps `<input>` with `field-sizing: content` inside a shrinkable flex
 * container and caps its width to `max-w-full` with ellipsis truncation.
 * Why: Without `min-w-0 max-w-full`, `field-sizing: content` grows past sibling
 * controls (e.g. `PageButtons`) and the viewport edge on long titles.
 * How: Combines `min-w-0 max-w-full` on both wrapper and input with `truncate`
 * so unfocused long titles ellipsize cleanly while focused inputs scroll.
 */
export const FlexInputComponent = React.forwardRef((props, ref) => {
	const {
		h1Ref,
		id,
		onBlur,
		onChange,
		onKeyDown,
		placeholder,
		value,
		width,
		className,
	} = props;
	return (
			<div
				className="flex min-w-0 max-w-full items-center"
				style={{ padding: "0.25rem" }}
			>
				<input
					className={`flexInput min-w-0 max-w-full truncate px-1 ${className ?? ""}`}
					id={id}
					onBlur={onBlur}
					onKeyDown={onKeyDown}
					onChange={onChange}
					placeholder={placeholder}
					ref={ref}
					style={{
						fieldSizing: "content",
					}}
					title={value || undefined}
					value={value}
				/>
			</div>
	);
});
