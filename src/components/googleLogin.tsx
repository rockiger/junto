import { Button } from "components/gsuite-components/button";
import IconButton from "components/gsuite-components/icon-button";
import { useGoogleAuth } from "lib/googleAuth";
import LogoutIcon from "mdi-react/LogoutIcon";
import PropTypes from "prop-types";
import type { MouseEvent } from "react";

import { Event } from "./Tracking";

type GoogleLoginProps = {
	buttonText?: string;
};

export default function GoogleLogin({
	buttonText = "Login with Google",
}: GoogleLoginProps) {
	const { isSignedIn, signIn, signOut } = useGoogleAuth();

	const handleAuthClick = () => {
		signIn();
		Event("Header", "Sign In Button", "");
	};

	const handleSignoutClick = (event: MouseEvent) => {
		signOut();
		event.preventDefault();
		Event("Header", "Sign Out Button", "");
	};

	if (isSignedIn) {
		return (
			<IconButton
				id="LogoutButton"
				onClick={handleSignoutClick}
				tooltip="Sign out"
			>
				<LogoutIcon />
			</IconButton>
		);
	}

	return (
		<span>
			<Button
				id="authorize_button"
				variant="primary"
				className="cursor-pointer bg-pub-primary px-5 text-pub-on-primary hover:bg-accent-dark data-hovered:bg-accent-dark data-pressed:bg-accent-dark"
				onPress={handleAuthClick}
			>
				{buttonText ?? "Login with Google"}
			</Button>
		</span>
	);
}

GoogleLogin.propTypes = {
	buttonText: PropTypes.node,
};
