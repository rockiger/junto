import { createFileRoute } from "@tanstack/react-router";

import { Support } from "components/staticPages";

/**
 * Public `/support` route wrapping the embedded Google Forms support page.
 *
 * What: Registers `/support` under the `/_public` layout shell.
 * Why: Keeps support requests on `fulcrum.wiki` using the existing public
 * header and footer without needing any backend infrastructure.
 * How: Renders `<Support />` via TanStack Router's `createFileRoute`.
 */
function SupportPage() {
	return <Support />;
}

export const Route = createFileRoute("/_public/support")({
	component: SupportPage,
});
