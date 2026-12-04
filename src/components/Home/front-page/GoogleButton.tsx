import clsx from "clsx";
import { Button } from "components/gsuite-components/button";

type GoogleButtonProps = {
	className?: string;
	onClick?: () => void;
	signIn?: boolean;
};

export function GoogleButton({
	className,
	onClick = () => {},
	signIn = true,
}: GoogleButtonProps) {
	return (
		<Button
			className={clsx(
				"cursor-pointer bg-pub-primary px-6 py-3 text-pub-on-primary hover:bg-accent-dark data-hovered:bg-accent-dark data-pressed:bg-accent-dark",
				className,
			)}
			variant="primary"
			onPress={onClick}
		>
			{signIn ? "Sign In" : "Sign Up"}
		</Button>
	);
}
