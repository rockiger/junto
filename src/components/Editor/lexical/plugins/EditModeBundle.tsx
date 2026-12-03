/**
 * Edit-only Lexical editor plugins grouped into a single lazy-loaded bundle.
 *
 * What: Combines `ToolbarPlugin` (plus link/image/embed/Drive modals),
 * `DraggableBlockPlugin`, `WikiSlashCommandPlugin`, and
 * `FloatingLinkEditorPlugin` behind one dynamic import boundary.
 * Why: Read-only page visits do not need edit toolbars, modals, slash menus,
 * or drag handles; splitting them out significantly shrinks the initial
 * `/page/$id` chunk while preloading on Edit-button hover keeps entering edit
 * mode instantaneous.
 * How: Exports `EditModeToolbar` (rendered above `.lexical-editor-scroller`)
 * and `EditModeOverlays` (portals/commands rendered inside `LexicalComposer`),
 * both loaded together via `loadEditModeBundle.ts`.
 */

import type { PageWidth } from "lib/pageWidth";
import type { LinkItem } from "../link-modal";
import DraggableBlockPlugin from "./DraggableBlockPlugin";
import FloatingLinkEditorPlugin from "./FloatingLinkEditorPlugin";
import ToolbarPlugin from "./ToolbarPlugin";
import WikiSlashCommandPlugin from "./WikiSlashCommandPlugin";

export type EditModeToolbarProps = {
	apiKey: string;
	fileId?: string;
	items: LinkItem[];
};

export function EditModeToolbar({
	apiKey,
	fileId,
	items,
}: EditModeToolbarProps) {
	return (
		<ToolbarPlugin
			apiKey={apiKey}
			bare
			fileId={fileId}
			items={items}
			readOnly={false}
		/>
	);
}

export type EditModeOverlaysProps = {
	floatingAnchorElem: HTMLElement | null;
	items: LinkItem[];
	pageWidth: PageWidth;
};

export function EditModeOverlays({
	floatingAnchorElem,
	items,
	pageWidth,
}: EditModeOverlaysProps) {
	return (
		<>
			{floatingAnchorElem ? (
				<DraggableBlockPlugin
					anchorElem={floatingAnchorElem}
					pageWidth={pageWidth}
				/>
			) : null}
			<WikiSlashCommandPlugin />
			<FloatingLinkEditorPlugin items={items} />
		</>
	);
}
