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
	Suspense,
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
import EditModeScrollPlugin from "./plugins/EditModeScrollPlugin";
import EditorShortcutsPlugin from "./plugins/EditorShortcutsPlugin";
import EmbedPlugin from "./plugins/EmbedPlugin";
import ExcalidrawPlugin from "./plugins/ExcalidrawPlugin";
import GoogleDriveLinkPlugin from "./plugins/GoogleDriveLinkPlugin";
import ImagesPlugin from "./plugins/ImagesPlugin";
import InternalWikiLinkPlugin from "./plugins/InternalWikiLinkPlugin";
import LayoutPlugin from "./plugins/LayoutPlugin";
import {
	LazyEditModeOverlays,
	LazyEditModeToolbar,
} from "./plugins/loadEditModeBundle";
import PasteLinkPlugin from "./plugins/PasteLinkPlugin";
import ReadOnlyCheckListPlugin from "./plugins/ReadOnlyCheckListPlugin";
import TitleNavigationPlugin from "./plugins/TitleNavigationPlugin";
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
	onChangeEditorState,
	onChangeMarkdown,
	onFocusTitle,
	pageFileName,
	pageWidth,
	readOnly,
	style,
	items,
	editorRef,
}) {
	const [editor] = useLexicalComposerContext();

	const syncWikiMarkdown = useCallback(() => {
		if (onChangeEditorState) {
			onChangeEditorState(() => editor.getEditorState().read($exportWikiMarkdown));
			return;
		}
		if (!onChangeMarkdown) return;
		editor.read(() => {
			onChangeMarkdown($exportWikiMarkdown());
		});
	}, [editor, onChangeEditorState, onChangeMarkdown]);

	const pageWidthAttr = pageWidth === PAGE_WIDTH_FULL ? undefined : pageWidth;

	return (
		<ExcalidrawPlugin
			fileId={fileId}
			pageFileName={pageFileName}
			syncWikiMarkdown={syncWikiMarkdown}
		>
			{/* Persistent sticky toolbar container keeps the same `[data-editor-toolbar]`
			    DOM element across read-only and lazy edit-mode transitions so
			    `EditModeScrollPlugin`'s ResizeObserver catches height expansion cleanly. */}
			<div
				data-editor-toolbar=""
				className="sticky top-0 z-10 border-b border-edge-strong bg-surface-container lg:top-14 lg:bg-white"
			>
				{!readOnly && (
					<Suspense fallback={null}>
						<LazyEditModeToolbar apiKey={apiKey} fileId={fileId} items={items} />
					</Suspense>
				)}
			</div>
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
			{!readOnly && (
				<Suspense fallback={null}>
					<LazyEditModeOverlays
						floatingAnchorElem={floatingAnchorElem}
						items={items}
						pageWidth={pageWidth}
					/>
				</Suspense>
			)}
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
			<ClickableLinkPlugin disabled={!readOnly} />
			<TablePlugin />
			<TabIndentationPlugin />
			<MarkdownShortcutPlugin transformers={WIKI_TRANSFORMERS} />
			<CodeHighlightPlugin />
			<BlockExitPlugin />
			<TitleNavigationPlugin onFocusTitle={onFocusTitle} />
			<EditorShortcutsPlugin />
			<ImagesPlugin fileId={fileId} />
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
					if (onChangeEditorState) {
						onChangeEditorState(() => editorState.read($exportWikiMarkdown));
						return;
					}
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
 * `onChangeMarkdown` receives the serialized Markdown on every change, while
 * `onChangeEditorState` (when provided) receives a lazy serializer closure so
 * callers can defer Markdown export into their debounce window.
 */
const LexicalWikiEditor = forwardRef(
	(
		{
			apiKey,
			canEdit,
			fileId,
			initialValue,
			items,
			onChangeEditorState,
			onChangeMarkdown,
			onFocusTitle,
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
			/**
			 * Focuses the editor at the start of the first line when in edit mode.
			 *
			 * Why: Jumping down from `input#editorInput` should land at the start of
			 * the document body and leave read-only mode untouched.
			 *
			 * How: Guards on `editor.isEditable()`, selects root start via a discrete
			 * update, then focuses Lexical so DOM selection reconciles immediately.
			 */
			focus: () => {
				const editor = editorRef.current;
				if (!editor || !editor.isEditable()) return false;
				editor.update(
					() => {
						$getRoot().selectStart();
					},
					{ discrete: true },
				);
				editor.focus(undefined, { defaultSelection: "rootStart" });
				return true;
			},
			/**
			 * Reads the plain text content of the current Lexical document.
			 *
			 * What: Returns `$getRoot().getTextContent()` without Markdown syntax.
			 * Why: Enables accurate live word counting in the page menu footer
			 * without re-rendering on every keystroke.
			 * How: Executes a synchronous read against the current editor state.
			 */
			getTextContent: () => {
				const editor = editorRef.current;
				if (!editor) return "";
				return editor.getEditorState().read(() => $getRoot().getTextContent());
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
					onChangeEditorState={onChangeEditorState}
					onChangeMarkdown={onChangeMarkdown}
					onFocusTitle={onFocusTitle}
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
