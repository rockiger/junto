import { Event } from "components/Tracking";
import { useGoogleAuth } from "lib/googleAuth";
import { useCallback, useEffect } from "react";
import GoogleDriveLogo from "static/googleDriveLogo.svg";
import googleDriveZeroLockIn from "static/img/google-drive-zero-lock-in.webp";
import modernBlockEditor from "static/img/modern-block-editor.webp";
import quicksearch from "static/img/quicksearch.webp";
import wikiPage from "static/img/wiki-page.webp";
import logo from "static/logo_48.svg";
import { AndEndsInSuccess } from "./AndEndsInSuccess";
import { GoogleButton } from "./GoogleButton";
import { HasAPlan } from "./HasAPlan";
import { HasAProblem } from "./HasAProblem";
import { Testimonials } from "./Testimonials";

const screenshotFrame =
	"block h-auto w-full max-w-full rounded-pub-card border border-pub-border bg-pub-background shadow-pub-md";

export default function FrontPage() {
	const { signIn } = useGoogleAuth();

	const handleFrontpageSignIn = useCallback(
		(label: string) => {
			Event("Frontpage", "GoogleButton", label);
			signIn();
		},
		[signIn],
	);

	useEffect(() => {
		const prevTitle = document.title;
		document.title =
			"Fulcrum Wiki: A knowledge base for you and your AI agents";

		const body = document.body;
		const prevOverflow = body.style.overflow;
		const prevFontSize = body.style.fontSize;
		body.style.overflow = "auto";
		body.style.fontSize = "1rem";

		const appMain = document.querySelector<HTMLElement>(".App-main");
		const prevAppMainPadding = appMain?.style.padding;
		if (appMain) appMain.style.padding = "0";

		return () => {
			document.title = prevTitle;
			body.style.overflow = prevOverflow;
			body.style.fontSize = prevFontSize;
			if (appMain && prevAppMainPadding !== undefined) {
				appMain.style.padding = prevAppMainPadding;
			}
		};
	}, []);

	return (
		<>
			<div
				id="front-page-hero"
				className="py-12 px-8 text-center sm:py-20 sm:px-[6%] lg:text-left"
			>
				<div className="block mx-auto lg:-mx-6 lg:-mt-6 lg:flex lg:flex-row">
					<div className="col mx-auto flex flex-1 flex-col justify-center pb-6 space-y-6 lg:px-6">
						<div
							id="product-logo"
							className="flex h-full items-center gap-2 mb-0 mx-auto text-fg-default no-underline lg:mx-0"
						>
							<img
								className="block size-10 shrink-0 md:size-10"
								src={logo}
								alt="App logo"
							/>
							<div className="font-semibold leading-none pt-1 text-2xl">
								Fulcrum Wiki
							</div>
						</div>
						<h1 className="frontpage-header text-4xl mb-6 mt-4 leading-tight font-semibold mx-auto text-center lg:text-left">
							A knowledge base for you and your AI agents, on{" "}
							<img
								alt="Google Drive"
								className="bottom-px h-[40px] inline relative"
								src={GoogleDriveLogo}
							/>
						</h1>
						<p>
							Write personal notes, research, and team docs as plain Markdown
							files in your own Google Drive. Connect Claude, ChatGPT, or Cursor
							through the built-in MCP server so your AI tools can search and
							update your wiki with you.
						</p>
						<div className="flex flex-wrap items-center justify-center gap-3 mb-16 lg:justify-start">
							<GoogleButton
								signIn={false}
								onClick={() => handleFrontpageSignIn("First")}
							/>
							<span className="text-sm font-medium text-pub-muted">
								Free with your Google account
							</span>
						</div>
					</div>
					<div className="col mx-auto flex flex-1 flex-col justify-center lg:px-6 lg:py-6">
						<img
							alt="Fulcrum Wiki page showing Q4 Product Launch with a project timeline and wiki sidebar"
							className={screenshotFrame}
							decoding="async"
							fetchPriority="high"
							loading="eager"
							src={wikiPage}
						/>
					</div>
				</div>
			</div>
			<HasAProblem />
			<AndEndsInSuccess />
			<section className="my-16 px-6 sm:my-28 sm:px-[6%]">
				<div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
					<div className="lg:col-span-7">
						<img
							alt="Fulcrum Wiki editor showing an Onboarding Flow page with an Excalidraw diagram, checklist, and formatting toolbar"
							className={screenshotFrame}
							decoding="async"
							loading="lazy"
							src={modernBlockEditor}
						/>
					</div>
					<div className="space-y-4 lg:col-span-5">
						<h2 className="frontpage-header text-[42px] font-medium leading-tight text-pub-foreground max-sm:text-3xl">
							Build structured pages, saved in your Google Drive
						</h2>
						<p className="text-pub-muted">
							Type{" "}
							<code className="rounded-pub-sm border border-pub-border bg-pub-surface px-1.5 py-0.5 text-sm text-pub-foreground">
								/
							</code>{" "}
							anywhere in the editor to insert tables, interactive checklists,
							code blocks, collapsible sections, or multi-column layouts. You
							can also add Mermaid diagrams, Excalidraw drawings, images, Google
							Drive file links, and embeds from YouTube, Figma, or Loom.
						</p>
						<p className="text-pub-muted">
							Every page is saved as a plain Markdown file in your own Google
							Drive, with nothing stored on Fulcrum servers. You keep full
							ownership of your files and can open or back them up anywhere.
						</p>
					</div>
				</div>
			</section>
			<section className="my-16 px-6 sm:my-28 sm:px-[6%]">
				<div className="mx-auto grid max-w-7xl grid-cols-1 gap-14 lg:grid-cols-2 lg:gap-12">
					<div className="flex flex-col space-y-4">
						<h2 className="frontpage-header text-3xl font-medium leading-tight text-pub-foreground">
							Find and organize your pages quickly
						</h2>
						<p className="text-pub-muted">
							Organize wikis across personal and Shared Drives, nest sub-pages
							in a clear hierarchy, and jump back to starred or recent pages
							from the dashboard.
						</p>
						<p className="text-pub-muted">
							Use instant search to jump straight to any page by title or
							content, or move pages between sections right inside Fulcrum.
						</p>
						<div className="mt-auto pt-4">
							<img
								alt="Fulcrum Wiki instant search dropdown listing matching wiki pages across folders"
								className={screenshotFrame}
								decoding="async"
								loading="lazy"
								src={quicksearch}
							/>
						</div>
					</div>
					<div className="flex flex-col space-y-4">
						<h2 className="frontpage-header text-3xl font-medium leading-tight text-pub-foreground">
							Works with Google Workspace
						</h2>
						<p className="text-pub-muted">
							Every page lives as a plain{" "}
							<code className="rounded-pub-sm border border-pub-border bg-pub-surface px-1.5 py-0.5 text-sm text-pub-foreground">
								.md
							</code>{" "}
							file inside your Google Drive folders, right next to your Docs,
							Sheets, and Slides. Add images from Drive, link directly to
							Workspace files, and share wikis through Shared Drives.
						</p>
						<p className="text-pub-muted">
							Fulcrum follows Google Drive&apos;s interface patterns, so you and
							your teammates can start reading and editing without learning a
							separate storage system.
						</p>
						<div className="mt-auto pt-4">
							<img
								alt="Google Drive Fulcrum Documents folder storing wiki pages as plain Markdown files"
								className={screenshotFrame}
								decoding="async"
								loading="lazy"
								src={googleDriveZeroLockIn}
							/>
						</div>
					</div>
				</div>
			</section>
			<Testimonials />
			<HasAPlan />
			<div className="mb-20 flex flex-col items-center">
				<GoogleButton onClick={() => handleFrontpageSignIn("HasAPlan")} />
			</div>
		</>
	);
}
