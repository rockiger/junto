import { CheckListPlugin } from "@lexical/react/LexicalCheckListPlugin";
import { ClickableLinkPlugin } from "@lexical/react/LexicalClickableLinkPlugin";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { EditorRefPlugin } from "@lexical/react/LexicalEditorRefPlugin";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { LinkPlugin } from "@lexical/react/LexicalLinkPlugin";
import { ListPlugin } from "@lexical/react/LexicalListPlugin";
import { MarkdownShortcutPlugin } from "@lexical/react/LexicalMarkdownShortcutPlugin";
import { OnChangePlugin } from "@lexical/react/LexicalOnChangePlugin";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { TabIndentationPlugin } from "@lexical/react/LexicalTabIndentationPlugin";
import { TablePlugin } from "@lexical/react/LexicalTablePlugin";
import { $getRoot } from "lexical";
import { PAGE_WIDTH_FULL } from "lib/pageWidth";
import {
	forwardRef,
	useCallback,
	useEffect,
	useImperativeHandle,
	useRef,
	useState,
} from "react";
import {
	$exportWikiMarkdown,
	$importWikiMarkdown,
	WIKI_NODES,
} from "./markdown";
import BlockExitPlugin from "./plugins/BlockExitPlugin";
import CodeHighlightPlugin from "./plugins/CodeHighlightPlugin";
import CollapsiblePlugin from "./plugins/CollapsiblePlugin";
import DraggableBlockPlugin from "./plugins/DraggableBlockPlugin";
import EditModeScrollPlugin from "./plugins/EditModeScrollPlugin";
import EditorShortcutsPlugin from "./plugins/EditorShortcutsPlugin";
import EmbedPlugin from "./plugins/EmbedPlugin";
import ExcalidrawPlugin from "./plugins/ExcalidrawPlugin";
import FloatingLinkEditorPlugin from "./plugins/FloatingLinkEditorPlugin";
import GoogleDriveLinkPlugin from "./plugins/GoogleDriveLinkPlugin";
import ImagesPlugin from "./plugins/ImagesPlugin";
import InternalWikiLinkPlugin from "./plugins/InternalWikiLinkPlugin";
import LayoutPlugin from "./plugins/LayoutPlugin";
import PasteLinkPlugin from "./plugins/PasteLinkPlugin";
import ReadOnlyCheckListPlugin from "./plugins/ReadOnlyCheckListPlugin";
import ToolbarPlugin from "./plugins/ToolbarPlugin";
import WikiSlashCommandPlugin from "./plugins/WikiSlashCommandPlugin";
import { wikiTheme } from "./theme";
import { WIKI_TRANSFORMERS } from "./transformers";

const PLACEHOLDER_TEXT =
	"Bring your content to life with text, images, files, code blocks and pictures from Google Drive. Did you know you can write even faster with Markdown?";

function scrollToDocumentStart(editor) {
	editor.update(
		() => {
			$getRoot().selectStart();
		},
		{ discrete: true },
	);

	requestAnimationFrame(() => {
		editor.getRootElement()?.scrollTo({ top: 0 });
		document.getElementById("main-content")?.scrollTo({ top: 0 });
		window.scrollTo({ top: 0 });
	});
}

function EditablePlugin({ readOnly }) {
	const [editor] = useLexicalComposerContext();
	useEffect(() => {
		editor.setEditable(!readOnly);
	}, [editor, readOnly]);
	return null;
}

function DocumentStartPlugin({ fileId }) {
	const [editor] = useLexicalComposerContext();

	useEffect(() => {
		scrollToDocumentStart(editor);
	}, [editor, fileId]);

	return null;
}

function WikiEditorInner({
	apiKey,
	canEdit,
	fileId,
	floatingAnchorElem,
	onAnchorRef,
	onChangeMarkdown,
	pageFileName,
	pageWidth,
	readOnly,
	style,
	items,
	editorRef,
}) {
	const [editor] = useLexicalComposerContext();

	const syncWikiMarkdown = useCallback(() => {
		if (!onChangeMarkdown) return;
		editor.read(() => {
			onChangeMarkdown($exportWikiMarkdown());
		});
	}, [editor, onChangeMarkdown]);

	const pageWidthAttr = pageWidth === PAGE_WIDTH_FULL ? undefined : pageWidth;

	return (
		<ExcalidrawPlugin
			fileId={fileId}
			pageFileName={pageFileName}
			syncWikiMarkdown={syncWikiMarkdown}
		>
			<ToolbarPlugin
				apiKey={apiKey}
				fileId={fileId}
				items={items}
				readOnly={readOnly}
			/>
			<div className="lexical-editor-scroller">
				<div className="lexical-editor-anchor lg:pl-2" ref={onAnchorRef}>
					{/* Eigener relative-Container innerhalb des Anchor-Paddings (lg:pl-2),
					    damit .lexical-placeholder dieselbe Referenzbox wie .lexical-content hat. */}
					<div className="relative">
						<RichTextPlugin
							contentEditable={
								<ContentEditable
									aria-placeholder={PLACEHOLDER_TEXT}
									className="lexical-content"
									data-page-width={pageWidthAttr}
									placeholder={
										<div
											className="lexical-placeholder"
											data-page-width={pageWidthAttr}
											style={{
												fontSize: style?.fontSize,
												padding: style?.padding,
											}}
										>
											<p className="lexical-paragraph">{PLACEHOLDER_TEXT}</p>
										</div>
									}
									style={style}
								/>
							}
							ErrorBoundary={LexicalErrorBoundary}
						/>
					</div>
				</div>
			</div>
			{!readOnly && floatingAnchorElem && (
				<DraggableBlockPlugin
					anchorElem={floatingAnchorElem}
					pageWidth={pageWidth}
				/>
			)}
			{!readOnly && <WikiSlashCommandPlugin />}
			<HistoryPlugin />
			<ListPlugin />
			{readOnly && canEdit ? (
				<ReadOnlyCheckListPlugin />
			) : (
				<CheckListPlugin disableTakeFocusOnClick={readOnly} />
			)}
			<LinkPlugin />
			<GoogleDriveLinkPlugin />
			<InternalWikiLinkPlugin readOnly={readOnly} />
			{!readOnly && <FloatingLinkEditorPlugin items={items} />}
			<ClickableLinkPlugin disabled={!readOnly} />
			<TablePlugin />
			<TabIndentationPlugin />
			<MarkdownShortcutPlugin transformers={WIKI_TRANSFORMERS} />
			<CodeHighlightPlugin />
			<BlockExitPlugin />
			<EditorShortcutsPlugin />
			<ImagesPlugin />
			<EmbedPlugin />
			<CollapsiblePlugin
				canEdit={canEdit}
				fileId={fileId}
				readOnly={readOnly}
			/>
			<PasteLinkPlugin />
			<LayoutPlugin />
			<EditablePlugin readOnly={readOnly} />
			<EditModeScrollPlugin readOnly={readOnly} />
			<EditorRefPlugin editorRef={editorRef} />
			<OnChangePlugin
				ignoreHistoryMergeTagChange
				ignoreSelectionChange
				onChange={(editorState) => {
					if (!onChangeMarkdown) return;
					const markdown = editorState.read($exportWikiMarkdown);
					onChangeMarkdown(markdown);
				}}
			/>
		</ExcalidrawPlugin>
	);
}

/**
 * Wiki editor on Lexical. `initialValue` is a raw Markdown string;
 * `onChangeMarkdown` receives the serialized Markdown on every change.
 */
const LexicalWikiEditor = forwardRef(
	(
		{
			apiKey,
			canEdit,
			fileId,
			initialValue,
			items,
			onChangeMarkdown,
			pageFileName,
			pageWidth,
			readOnly,
			style,
		},
		ref,
	) => {
		const editorRef = useRef(null);
		const [floatingAnchorElem, setFloatingAnchorElem] = useState(null);

		const onAnchorRef = useCallback((elem) => {
			if (elem !== null) {
				setFloatingAnchorElem(elem);
			}
		}, []);

		useImperativeHandle(ref, () => ({
			focus: () => {
				if (editorRef.current) editorRef.current.focus();
			},
		}));

		// The initial config is only read on mount; later readOnly changes are
		// applied by EditablePlugin, content stays within the same editor.
		const [initialConfig] = useState(() => ({
			editable: !readOnly,
			editorState: () => $importWikiMarkdown(initialValue),
			namespace: "wiki-editor",
			nodes: WIKI_NODES,
			onError: (error) => {
				throw error;
			},
			theme: wikiTheme,
		}));

		return (
			<LexicalComposer initialConfig={initialConfig} key={fileId}>
				<DocumentStartPlugin fileId={fileId} />
				<WikiEditorInner
					apiKey={apiKey}
					canEdit={canEdit}
					editorRef={editorRef}
					fileId={fileId}
					floatingAnchorElem={floatingAnchorElem}
					items={items}
					onAnchorRef={onAnchorRef}
					onChangeMarkdown={onChangeMarkdown}
					pageFileName={pageFileName}
					pageWidth={pageWidth}
					readOnly={readOnly}
					style={style}
				/>
			</LexicalComposer>
		);
	},
);

export default LexicalWikiEditor;
