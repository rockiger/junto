/**
 * Header-Trigger für den "Connect AI"-Dialog.
 *
 * WAS: Rendert einen IconButton im Fulcrum-Header und lädt `ConnectAIDialog`
 *      erst beim Öffnen per `React.lazy`.
 * WARUM: Hält das initiale Frontend-Bundle klein und folgt exakt demselben
 *        Pattern wie `<Help />` in `src/components/help/help.jsx`.
 * WIE: Verwaltet einen lokalen `isOpen`-State und zeigt `ConnectAIDialog`
 *      innerhalb von `<Suspense>` an.
 */

import IconButton from "components/gsuite-components/icon-button";
import RobotOutlineIcon from "mdi-react/RobotOutlineIcon";
import { lazy, Suspense, useState } from "react";

const ConnectAIDialog = lazy(() => import("./ConnectAIDialog"));

export function ConnectAI() {
	const [isOpen, setIsOpen] = useState(false);

	return (
		<>
			<IconButton
				id="ConnectAIButton"
				onClick={() => setIsOpen(true)}
				tooltip="Connect AI"
				className="hidden md:inline-flex"
			>
				<RobotOutlineIcon />
			</IconButton>
			{isOpen && (
				<Suspense fallback={null}>
					<ConnectAIDialog isOpen={isOpen} onClose={() => setIsOpen(false)} />
				</Suspense>
			)}
		</>
	);
}

export default ConnectAI;
