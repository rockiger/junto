import React from "react";
import { FlexInputComponent } from "./FlexInput-component";

/**
 * Forwarding wrapper around `FlexInputComponent`.
 *
 * What: Passes title input props directly to `FlexInputComponent`.
 * Why: `FlexInputComponent` relies on CSS `field-sizing: content`, so the
 * legacy `offsetWidth` measurement effect and state caused redundant re-renders
 * on every title keystroke without affecting layout.
 * How: Renders `FlexInputComponent` with forwarded ref and props.
 */
export const FlexInput = React.forwardRef((props, ref) => {
	const {
		id = "",
		onBlur,
		onChange,
		onKeyDown,
		placeholder,
		value,
		className,
	} = props;

	return (
		<FlexInputComponent
			className={className}
			id={id}
			onBlur={onBlur}
			onChange={onChange}
			onKeyDown={onKeyDown}
			placeholder={placeholder}
			ref={ref}
			value={value}
		/>
	);
});
