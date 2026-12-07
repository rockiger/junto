import { Link } from "@tanstack/react-router";
import { FEEDBACK_FORM_EMBED_URL, FEEDBACK_FORM_URL } from "lib/constants";
import { useEffect } from "react";

/**
 * Public support and feedback page with an embedded Google Form.
 *
 * What: Renders a short intro with links to `/faq` and the standalone form,
 * followed by the embedded Google Form iframe at `FEEDBACK_FORM_EMBED_URL`.
 * Why: Lets users report bugs, ask questions, or send feedback right on
 * fulcrum.wiki without exposing a personal email address or relying on
 * `mailto:` handlers, while staying 100% zero-backend.
 * How: Sets `document.title` and body scrolling on mount with cleanup on
 * unmount, and frames the iframe with `public-theme.css` surface tokens.
 */
export function Support() {
	useEffect(() => {
		const prevTitle = document.title;
		const prevOverflowY = document.body.style.overflowY;
		document.title = "Support - Fulcrum.wiki";
		document.body.style.overflowY = "auto";

		return () => {
			document.title = prevTitle;
			document.body.style.overflowY = prevOverflowY;
		};
	}, []);

	return (
		<section className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 lg:py-12">
			<h1 className="text-3xl font-semibold leading-tight text-pub-foreground">
				Support and feedback
			</h1>
			<p className="mt-3 text-pub-muted">
				Report a bug, suggest a feature, or ask a question about Fulcrum Wiki.
				You can also check the{" "}
				<Link
					to="/faq"
					className="text-pub-primary underline underline-offset-2"
				>
					FAQ
				</Link>{" "}
				first, or{" "}
				<a
					href={FEEDBACK_FORM_URL}
					target="_blank"
					rel="noopener noreferrer"
					className="text-pub-primary underline underline-offset-2"
				>
					open the form in a new tab
				</a>{" "}
				if it does not load below.
			</p>
			<div className="mt-6 overflow-hidden rounded-pub-card border border-pub-border bg-pub-background shadow-pub-sm">
				<iframe
					src={FEEDBACK_FORM_EMBED_URL}
					title="Fulcrum Wiki support and feedback form"
					className="block min-h-[900px] w-full border-0"
					loading="lazy"
				>
					Loading...
				</iframe>
			</div>
		</section>
	);
}
