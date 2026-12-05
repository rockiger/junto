/**
 * Header-Trigger für den "Connect AI"-Dialog.
 *
 * WAS: Rendert einen IconButton im Fulcrum-Header mit Onboarding-Hint
 *      (`dashboard.connect_ai`), trackt das Öffnen als GA4-Activation-Event
 *      und lädt `ConnectAIDialog` erst beim Öffnen per `React.lazy`.
 * WARUM: Hält das initiale Frontend-Bundle klein, macht MCP/AI auf `/home`
 *        direkt entdeckbar und verhindert auf Mobilgeräten (< md) einen
 *        freistehenden Hint-Punkt durch Ausblenden des gesamten Hint-Wrappers.
 * WIE: Versteckt den äußeren Container per `hidden md:inline-flex`, verwaltet
 *      einen lokalen `isOpen`-State und zeigt `ConnectAIDialog` innerhalb von
 *      `<Suspense>` an.
 */

import { Hint } from "components/gsuite-components/hint";
import IconButton from "components/gsuite-components/icon-button";
import { Event } from "components/Tracking";
import RobotOutlineIcon from "mdi-react/RobotOutlineIcon";
import { lazy, Suspense, useState } from "react";

const ConnectAIDialog = lazy(() => import("./ConnectAIDialog"));

export function ConnectAI() {
	const [isOpen, setIsOpen] = useState(false);

	const handleOpen = () => {
		Event("Activation", "Connect AI Opened", "header");
		setIsOpen(true);
	};

	return (
		<>
			<div className="hidden md:inline-flex">
				<Hint id="connect_ai" scope="dashboard">
					<IconButton
						id="ConnectAIButton"
						onClick={handleOpen}
						tooltip="Connect AI"
					>
						<RobotOutlineIcon />
					</IconButton>
				</Hint>
			</div>
			{isOpen && (
				<Suspense fallback={null}>
					<ConnectAIDialog isOpen={isOpen} onClose={() => setIsOpen(false)} />
				</Suspense>
			)}
		</>
	);
}

export default ConnectAI;
