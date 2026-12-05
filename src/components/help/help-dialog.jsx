/**
 * Inhalt des Hilfe-Dialogs mit responsiver Tab-Navigation.
 *
 * WAS: Zeigt die Reiter "Fulcrum FAQ", "Connect AI", "Shortcuts",
 *      "Editor Shortcuts" und "Editor Completions" in einem React-Aria-`Tabs`-Layout.
 * WARUM: Auf Mobilgeräten (ab 375px) wird der separate "Connect AI"-Header-Button
 *        ausgeblendet und eine 192px breite linke Tab-Spalte würde den Lesebereich
 *        erdrücken. Deshalb wandern die Reiter auf schmalen Viewports als horizontal
 *        scrollbare Leiste nach oben und bleiben beim Scrollen fixiert.
 * WIE: Schaltet `orientation` per `useMediaQuery("(min-width: 768px)")` zwischen
 *      horizontal (Mobile) und vertikal (Desktop) um und wendet `prose` gezielt nur
 *      auf die Text-/Tabellen-Reiter an, nicht auf `ConnectAIContent`.
 */

import { ConnectAIContent } from "components/connectAI/ConnectAIContent";
import {
	Tab,
	TabList,
	TabPanel,
	TabPanels,
	Tabs,
} from "components/gsuite-components";
import { Event } from "components/Tracking";
import { useMediaQuery } from "lib/hooks/useMediaQuery";
import { SelectionIndicator } from "react-aria-components";

import { EditorShortcuts } from "./editor-shortcuts";
import { FulcrumFaq } from "./fulcrum-faq";
import { GlobalShortcuts } from "./global-shortcuts";
import { MarkdownCompletions } from "./markdown-completions";

const MD_MEDIA_QUERY = "(min-width: 768px)";

const helpTabClassName =
	"relative flex min-h-11 shrink-0 cursor-pointer items-center whitespace-nowrap px-3 py-2.5 text-left text-sm text-fg-muted outline-none transition-colors hover:text-fg-default data-focus-visible:ring-2 data-focus-visible:ring-accent/35 data-focus-visible:ring-inset data-selected:font-medium data-selected:text-tab-selected md:w-full md:whitespace-normal md:py-3";

const prosePanelClassName =
	"prose prose-stone prose-sm sm:prose-base max-w-none outline-none [&>:first-child]:mt-0";

export { HelpDialogContent };

/**
 * Responsiver Reiter-Inhalt des Hilfe-Dialogs.
 */
export default function HelpDialogContent() {
	const isMediumUp = useMediaQuery(MD_MEDIA_QUERY);

	return (
		<Tabs
			orientation={isMediumUp ? "vertical" : "horizontal"}
			onSelectionChange={(key) => {
				if (key === "connect-ai") {
					Event("Activation", "Connect AI Opened", "help");
				}
			}}
			className="flex min-h-0 w-full flex-1 flex-col gap-0 md:flex-row"
		>
			<TabList
				aria-label="Help"
				className="-mx-4 flex shrink-0 flex-row gap-1 overflow-x-auto border-b border-border px-4 sm:-mx-6 sm:px-6 md:mx-0 md:w-48 md:flex-col md:gap-0 md:overflow-visible md:border-r md:border-b-0 md:px-0"
			>
				<Tab id="faq" className={helpTabClassName}>
					<span>Fulcrum FAQ</span>
					<SelectionIndicator className="bg-tab-selected absolute right-0 bottom-0 left-0 h-[2px] md:top-0 md:right-0 md:bottom-0 md:left-auto md:h-auto md:w-[3px]" />
				</Tab>
				<Tab id="connect-ai" className={helpTabClassName}>
					<span>Connect AI</span>
					<SelectionIndicator className="bg-tab-selected absolute right-0 bottom-0 left-0 h-[2px] md:top-0 md:right-0 md:bottom-0 md:left-auto md:h-auto md:w-[3px]" />
				</Tab>
				<Tab id="shortcuts" className={helpTabClassName}>
					<span>Shortcuts</span>
					<SelectionIndicator className="bg-tab-selected absolute right-0 bottom-0 left-0 h-[2px] md:top-0 md:right-0 md:bottom-0 md:left-auto md:h-auto md:w-[3px]" />
				</Tab>
				<Tab id="editor-shortcuts" className={helpTabClassName}>
					<span>Editor Shortcuts</span>
					<SelectionIndicator className="bg-tab-selected absolute right-0 bottom-0 left-0 h-[2px] md:top-0 md:right-0 md:bottom-0 md:left-auto md:h-auto md:w-[3px]" />
				</Tab>
				<Tab id="editor-completions" className={helpTabClassName}>
					<span>Editor Completions</span>
					<SelectionIndicator className="bg-tab-selected absolute right-0 bottom-0 left-0 h-[2px] md:top-0 md:right-0 md:bottom-0 md:left-auto md:h-auto md:w-[3px]" />
				</Tab>
			</TabList>

			<TabPanels className="min-h-0 min-w-0 flex-1 overflow-y-auto pt-4 md:pt-0 md:pl-6">
				<TabPanel id="faq" className={prosePanelClassName}>
					<FulcrumFaq />
				</TabPanel>
				<TabPanel id="connect-ai" className="outline-none">
					<ConnectAIContent />
				</TabPanel>
				<TabPanel id="shortcuts" className={prosePanelClassName}>
					<GlobalShortcuts />
				</TabPanel>
				<TabPanel id="editor-shortcuts" className={prosePanelClassName}>
					<EditorShortcuts />
				</TabPanel>
				<TabPanel id="editor-completions" className={prosePanelClassName}>
					<MarkdownCompletions />
				</TabPanel>
			</TabPanels>
		</Tabs>
	);
}
