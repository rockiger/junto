import { Event } from "components/Tracking";
import { useGoogleAuth } from "lib/googleAuth";
import { useCallback, useEffect } from "react";
import GoogleDriveLogo from "static/googleDriveLogo.svg";
import gsuiteIntegrations from "static/img/gsuite-integrations.png";
import instantSearch from "static/img/instant-search.png";
import page01 from "static/img/page01.webp";
import page02 from "static/img/page02.webp";
import logo from "static/logo_48.svg";
import { AndEndsInSuccess } from "./AndEndsInSuccess";
import { GoogleButton } from "./GoogleButton";
import { HasAPlan } from "./HasAPlan";
import { HasAProblem } from "./HasAProblem";
import { Testimonials } from "./Testimonials";

const imgShadow =
	"w-full max-w-full rounded-lg border border-[#eee] shadow-[0px_1px_8px_0px_rgba(0,0,0,0.2),0px_3px_4px_0px_rgba(0,0,0,0.14),0px_3px_3px_-2px_rgba(0,0,0,0.12)]";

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
							alt="Fulcrum Wiki page view"
							className={imgShadow}
							decoding="async"
							src={page01}
						/>
					</div>
				</div>
			</div>
			<HasAProblem />
			<AndEndsInSuccess />
			<div className="my-12 px-[6%] sm:my-32">
				<div className="mx-auto flex max-w-7xl flex-col lg:-mt-6 lg:flex-row">
					<div className="col mx-auto flex flex-1 flex-col justify-center px-6 py-6 lg:px-6">
						<img
							alt=""
							className={imgShadow}
							decoding="async"
							loading="lazy"
							src={page02}
						/>
					</div>
					<div className="col mx-auto flex flex-1 flex-col justify-center px-6 py-6 space-y-4 lg:px-6">
						<h2 className="frontpage-header max-w-[45rem] text-[42px] leading-tight font-medium max-sm:text-3xl">
							Build structured pages, saved in your Google Drive
						</h2>
						<p>
							Type <code>/</code> anywhere in the editor to insert tables,
							interactive checklists, code blocks, collapsible sections, or
							multi-column layouts. You can also add Mermaid diagrams,
							Excalidraw drawings, images, Google Drive file links, and embeds
							from YouTube, Figma, or Loom.
						</p>
						<p>
							Every page is saved as a plain Markdown file in your own Google
							Drive, with nothing stored on Fulcrum servers. You keep full
							ownership of your files and can open or back them up anywhere.
						</p>
					</div>
				</div>
			</div>
			<div className="my-12 px-[6%] sm:my-32">
				<div className="mx-auto flex max-w-7xl flex-col lg:-mt-6 lg:flex-row">
					<div className="col mx-auto flex flex-1 flex-col justify-center px-6 py-6 space-y-4 lg:px-6">
						<h2 className="frontpage-header max-w-180 text-3xl leading-tight font-medium max-sm:text-3xl">
							Find and organize your pages quickly
						</h2>
						<p>
							Organize wikis across personal and Shared Drives, nest sub-pages
							in a clear hierarchy, and jump back to starred or recent pages
							from the dashboard.
						</p>
						<p>
							Use instant search to jump straight to any page by title or
							content, or move pages between sections right inside Fulcrum.
						</p>
						<img
							alt="Search"
							className={`max-w-161.25 w-full ${imgShadow}`}
							decoding="async"
							loading="lazy"
							src={instantSearch}
						/>
					</div>
					<div className="col mx-auto flex flex-1 flex-col justify-start px-6 py-6 space-y-4 lg:px-6">
						<h2 className="frontpage-header max-w-180 text-3xl leading-tight font-medium max-sm:text-3xl">
							Works with Google Workspace
						</h2>
						<p>
							Connect your wiki pages to the rest of Google Workspace. Add
							images from Drive, link directly to Google Docs, Sheets, and
							Slides, and share wikis with your team through Shared Drives.
						</p>
						<p>
							Fulcrum uses Google&apos;s familiar Drive interface patterns, so
							teammates can start reading and editing without learning a
							separate tool.
						</p>

						<img
							alt="Share pages"
							className={`max-w-160.75 ${imgShadow}`}
							decoding="async"
							loading="lazy"
							src={gsuiteIntegrations}
						/>
					</div>
				</div>
			</div>
			<Testimonials />
			<HasAPlan />
			<div className="mb-20 flex flex-col items-center">
				<GoogleButton onClick={() => handleFrontpageSignIn("HasAPlan")} />
			</div>
		</>
	);
}
