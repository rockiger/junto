import RayStartArrowIcon from "mdi-react/RayStartArrowIcon";
import type { ReactNode } from "react";

function Step({
	children,
	headline,
	position,
}: {
	children: ReactNode;
	headline: string;
	position: string;
}) {
	return (
		<div className="col flex flex-1 flex-col items-center justify-start px-6 py-6 lg:px-6">
			<div className="mt-12 flex h-24 w-24 items-center justify-center rounded-full border-4 border-white bg-[#4285F4] text-white shadow-sm">
				<span className="text-5xl font-normal">{position}</span>
			</div>
			<h4 className="mt-4 text-center text-xl">{headline}</h4>
			<p className="mt-2 text-center">{children}</p>
			<RayStartArrowIcon
				aria-hidden
				className="mt-4 h-8 w-8 rotate-90 shrink-0 text-[#4285F4] lg:rotate-0"
			/>
		</div>
	);
}

export function HasAPlan() {
	return (
		<div className="py-20 px-6 sm:px-[6%]">
			<div className="text-center">
				<h2 className="frontpage-header mx-auto my-8 text-center text-[42px] leading-tight font-medium max-sm:text-3xl">
					Three steps to get organized in Google Drive
				</h2>
				<div className="mx-auto flex max-w-7xl flex-col lg:-mt-6 lg:flex-row">
					<Step headline="Sign in with your Google account" position="1">
						Click Sign in, accept the Google Drive permissions, and Fulcrum
						creates your personal wiki right away. No separate registration is
						needed.
					</Step>
					<Step headline="Capture your knowledge" position="2">
						Write notes, add diagrams or tables, and link to files in your
						Google Drive. Everything is saved as Markdown in your personal wiki.
					</Step>
					<Step headline="Add more wikis as you grow" position="3">
						Need a separate space for a project or a team? Create additional
						wikis right inside Fulcrum or from Google Drive, including Shared
						Drives.
					</Step>
				</div>
			</div>
		</div>
	);
}
