import { $createCodeNode, $isCodeNode } from "@lexical/code-core";
import { $isLinkNode, TOGGLE_LINK_COMMAND } from "@lexical/link";
import {
	$isListNode,
	INSERT_CHECK_LIST_COMMAND,
	INSERT_ORDERED_LIST_COMMAND,
	INSERT_UNORDERED_LIST_COMMAND,
	ListNode,
	REMOVE_LIST_COMMAND,
} from "@lexical/list";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import {
	$createHeadingNode,
	$createQuoteNode,
	$isHeadingNode,
	$isQuoteNode,
} from "@lexical/rich-text";
import {
	$getSelectionStyleValueForProperty,
	$patchStyleText,
	$setBlocksType,
} from "@lexical/selection";
import {
	$deleteTableColumnAtSelection,
	$deleteTableRowAtSelection,
	$getTableNodeFromLexicalNodeOrThrow,
	$insertTableColumnAtSelection,
	$insertTableRowAtSelection,
	$isTableCellNode,
	$isTableRowNode,
	INSERT_TABLE_COMMAND,
	TableCellHeaderStates,
	type TableCellNode,
} from "@lexical/table";
import {
	$findMatchingParent,
	$getNearestNodeOfType,
	mergeRegister,
} from "@lexical/utils";
import clsx from "clsx";
import { Hint } from "components/gsuite-components/hint";
import { Tooltip } from "components/gsuite-components/tooltip";
import { getParentFolderId } from "components/Sidebar/Sidebar-helper";
import {
	$createParagraphNode,
	$createTextNode,
	$getSelection,
	$isRangeSelection,
	$isRootOrShadowRoot,
	COMMAND_PRIORITY_CRITICAL,
	COMMAND_PRIORITY_EDITOR,
	type ElementNode,
	FORMAT_TEXT_COMMAND,
	SELECTION_CHANGE_COMMAND,
	type TextFormatType,
} from "lexical";
import { OPEN_LINK_DIALOG_COMMAND } from "./editorCommands";
import { seedDriveBlobUrl } from "lib/driveBlobCache";
import { driveImageSrc, uploadBinaryFile } from "lib/gdrive";
import { appendToTree } from "lib/query/files-cache";
import { useFileTree } from "lib/query/files-queries";
import { queryClient } from "lib/query/query-client";
import ChevronRightBoxOutlineIcon from "mdi-react/ChevronRightBoxOutlineIcon";
import CodeTagsIcon from "mdi-react/CodeTagsIcon";
import DrawIcon from "mdi-react/DrawIcon";
import FormatBoldIcon from "mdi-react/FormatBoldIcon";
import FormatColorHighlightIcon from "mdi-react/FormatColorHighlightIcon";
import FormatColorTextIcon from "mdi-react/FormatColorTextIcon";
import FormatHeader2Icon from "mdi-react/FormatHeader2Icon";
import FormatHeader3Icon from "mdi-react/FormatHeader3Icon";
import FormatItalicIcon from "mdi-react/FormatItalicIcon";
import FormatListBulletedIcon from "mdi-react/FormatListBulletedIcon";
import FormatListChecksIcon from "mdi-react/FormatListChecksIcon";
import FormatListNumberedIcon from "mdi-react/FormatListNumberedIcon";
import FormatQuoteCloseIcon from "mdi-react/FormatQuoteCloseIcon";
import FormatStrikethroughIcon from "mdi-react/FormatStrikethroughVariantIcon";
import FormatUnderlineIcon from "mdi-react/FormatUnderlineIcon";
import GoogleDriveIcon from "mdi-react/GoogleDriveIcon";
import ImageIcon from "mdi-react/ImageIcon";
import LinkIcon from "mdi-react/LinkIcon";
import LinkVariantIcon from "mdi-react/LinkVariantIcon";
import PageLayoutHeaderIcon from "mdi-react/PageLayoutHeaderIcon";
import PlayBoxOutlineIcon from "mdi-react/PlayBoxOutlineIcon";
import TableColumnPlusAfterIcon from "mdi-react/TableColumnPlusAfterIcon";
import TableColumnRemoveIcon from "mdi-react/TableColumnRemoveIcon";
import TableLargeIcon from "mdi-react/TableLargeIcon";
import TableLargeRemoveIcon from "mdi-react/TableLargeRemoveIcon";
import TableRowPlusAfterIcon from "mdi-react/TableRowPlusAfterIcon";
import TableRowRemoveIcon from "mdi-react/TableRowRemoveIcon";
import UploadIcon from "mdi-react/UploadIcon";
import ViewColumnIcon from "mdi-react/ViewColumnIcon";
import {
	type ComponentProps,
	type MouseEvent,
	type ReactNode,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import {
	Menu,
	MenuItem,
	MenuTrigger,
	Popover,
	ToggleButton,
	type ToggleButtonRenderProps,
} from "react-aria-components";
import type { IFile } from "types/app-state";
import type { DriveImagePickerModalHandle } from "../drive-image-picker-modal";
import { DriveImagePickerModal } from "../drive-image-picker-modal";
import type { EmbedUrlModalHandle } from "../embed-url-modal";
import { EmbedUrlModal } from "../embed-url-modal";
import { getDocument } from "../gpicker";
import type { ImageUrlModalHandle } from "../image-url-modal";
import { ImageUrlModal } from "../image-url-modal";
import { LAYOUT_PRESETS } from "../layoutPresets";
import { HIGHLIGHT_COLORS, TEXT_COLORS } from "../lib/textColors";
import type { LinkItem, LinkModalHandle } from "../link-modal";
import { LinkModal } from "../link-modal";
import { $createWikiLinkNode } from "../nodes/WikiLinkNode";
import { ColorPickerButton } from "../ui/ColorPickerButton";
import { INSERT_COLLAPSIBLE_COMMAND } from "./CollapsiblePlugin";
import { INSERT_EMBED_COMMAND } from "./EmbedPlugin";
import { INSERT_EXCALIDRAW_COMMAND } from "./ExcalidrawPlugin";
import { INSERT_IMAGE_COMMAND } from "./ImagesPlugin";
import { INSERT_LAYOUT_COMMAND } from "./LayoutPlugin";
import { $editLinkNode } from "./linkNodeEdit";

const ICON_CLASS = "size-[18px]";
const MENU_ICON_CLASS = "size-5 shrink-0";

const toolbarToggleClass = ({
	isSelected,
	isPressed,
}: ToggleButtonRenderProps) =>
	clsx(
		"flex size-9 items-center justify-center rounded-md outline-none transition-colors lg:size-6 lg:rounded-sm",
		"focus-visible:ring-2 focus-visible:ring-accent",
		isSelected
			? "bg-icon-blue-lighter text-accent"
			: "text-fg-muted hover:bg-surface-alt hover:text-fg-default",
		isPressed && !isSelected && "bg-surface-hover",
	);

const menuItemClass =
	"flex cursor-default items-center gap-2 px-3 py-2 text-sm text-fg-default outline-none hover:bg-surface-hover focus:bg-surface-hover";

function EditorToolbar({
	bare = false,
	children,
	readOnly,
}: {
	bare?: boolean;
	children: ReactNode;
	readOnly: boolean;
}) {
	const content = !readOnly ? (
		<div
			className={clsx(
				"flex w-full min-w-0 gap-1 overflow-x-auto overscroll-x-contain px-2 py-1.5",
				"[-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
				"lg:mx-4 lg:mb-4 lg:max-w-[calc(100%-2rem)] lg:gap-0 lg:overflow-auto lg:rounded-full lg:bg-surface-container lg:px-5 lg:py-2",
			)}
		>
			{children}
		</div>
	) : null;

	if (bare) {
		return content;
	}

	return (
		<div
			data-editor-toolbar=""
			className="sticky top-0 z-10 border-b border-edge-strong bg-surface-container lg:top-14 lg:bg-white"
		>
			{content}
		</div>
	);
}

function ToolbarGroup({ children }: { children: ReactNode }) {
	return (
		<div
			className={clsx(
				"flex shrink-0 items-center gap-0.5",
				"max-lg:border-r max-lg:border-edge-strong max-lg:px-1 max-lg:last:border-r-0",
				"lg:mr-4 lg:last:mr-0",
			)}
		>
			{children}
		</div>
	);
}

type ToolbarButtonProps = Omit<
	ComponentProps<typeof ToggleButton>,
	"children" | "className" | "isSelected"
> & {
	active?: boolean;
	children: ReactNode;
	title: string;
};

function ToolbarButton({
	active = false,
	title,
	children,
	...props
}: ToolbarButtonProps) {
	return (
		<Tooltip content={title}>
			<ToggleButton
				{...props}
				aria-label={title}
				className={toolbarToggleClass}
				isSelected={active}
			>
				{children}
			</ToggleButton>
		</Tooltip>
	);
}

function cellHasRowHeader(cell: TableCellNode): boolean {
	return (
		(cell as TableCellNode & { __headerState: number }).__headerState ===
		TableCellHeaderStates.ROW
	);
}

export interface ToolbarPluginProps {
	apiKey: string;
	bare?: boolean;
	fileId?: string;
	items: LinkItem[];
	readOnly: boolean;
}

export default function ToolbarPlugin({
	apiKey,
	bare = false,
	fileId,
	items,
	readOnly,
}: ToolbarPluginProps) {
	const [editor] = useLexicalComposerContext();
	const { data: initialFiles = [] } = useFileTree();
	const modalRef = useRef<LinkModalHandle>(null);
	const imageUrlModalRef = useRef<ImageUrlModalHandle>(null);
	const embedUrlModalRef = useRef<EmbedUrlModalHandle>(null);
	const driveImagePickerRef = useRef<DriveImagePickerModalHandle>(null);
	const imageInputRef = useRef<HTMLInputElement>(null);
	const [blockType, setBlockType] = useState("paragraph");
	const [formats, setFormats] = useState<Record<string, boolean>>({});
	const [textColor, setTextColor] = useState("");
	const [highlightColor, setHighlightColor] = useState("");
	const [isLink, setIsLink] = useState(false);
	const [isInTable, setIsInTable] = useState(false);

	const updateToolbar = useCallback(() => {
		const selection = $getSelection();
		if (!$isRangeSelection(selection)) return;

		const nextBold = selection.hasFormat("bold");
		const nextCode = selection.hasFormat("code");
		const nextItalic = selection.hasFormat("italic");
		const nextStrikethrough = selection.hasFormat("strikethrough");
		const nextUnderline = selection.hasFormat("underline");
		setFormats((prev) =>
			prev.bold === nextBold &&
			prev.code === nextCode &&
			prev.italic === nextItalic &&
			prev.strikethrough === nextStrikethrough &&
			prev.underline === nextUnderline
				? prev
				: {
						bold: nextBold,
						code: nextCode,
						italic: nextItalic,
						strikethrough: nextStrikethrough,
						underline: nextUnderline,
					},
		);
		setTextColor($getSelectionStyleValueForProperty(selection, "color", ""));
		setHighlightColor(
			$getSelectionStyleValueForProperty(selection, "background-color", ""),
		);

		const anchorNode = selection.anchor.getNode();
		const element =
			anchorNode.getKey() === "root"
				? anchorNode
				: $findMatchingParent(anchorNode, (node) => {
						const parent = node.getParent();
						return parent !== null && $isRootOrShadowRoot(parent);
					});

		let nextBlockType = "paragraph";
		if ($isListNode(element)) {
			const parentList = $getNearestNodeOfType(anchorNode, ListNode);
			nextBlockType = parentList
				? parentList.getListType()
				: element.getListType();
		} else if ($isHeadingNode(element)) {
			nextBlockType = element.getTag();
		} else if ($isQuoteNode(element)) {
			nextBlockType = "quote";
		} else if ($isCodeNode(element)) {
			nextBlockType = "code";
		}
		setBlockType(nextBlockType);

		setIsLink($findMatchingParent(anchorNode, $isLinkNode) != null);
		setIsInTable($findMatchingParent(anchorNode, $isTableCellNode) != null);
	}, []);

	useEffect(() => {
		if (readOnly) {
			return;
		}
		editor.getEditorState().read(updateToolbar);
		return mergeRegister(
			editor.registerUpdateListener(({ editorState }) => {
				editorState.read(updateToolbar);
			}),
			editor.registerCommand(
				SELECTION_CHANGE_COMMAND,
				() => {
					updateToolbar();
					return false;
				},
				COMMAND_PRIORITY_CRITICAL,
			),
		);
	}, [editor, readOnly, updateToolbar]);

	const formatText = (format: TextFormatType) => (event: MouseEvent) => {
		event.preventDefault();
		editor.dispatchCommand(FORMAT_TEXT_COMMAND, format);
	};

	const toggleBlock =
		(type: string, createNode: () => ElementNode) => (event: MouseEvent) => {
			event.preventDefault();
			editor.update(() => {
				const selection = $getSelection();
				if (!$isRangeSelection(selection)) return;
				$setBlocksType(selection, () =>
					blockType === type ? $createParagraphNode() : createNode(),
				);
			});
		};

	const toggleList =
		(type: string, command: typeof INSERT_UNORDERED_LIST_COMMAND) =>
		(event: MouseEvent) => {
			event.preventDefault();
			if (blockType === type) {
				editor.dispatchCommand(REMOVE_LIST_COMMAND, undefined);
			} else {
				editor.dispatchCommand(command, undefined);
			}
		};

	const onClickLink = async (event: MouseEvent) => {
		event.preventDefault();
		await openLinkDialog();
	};

	const openLinkDialog = async () => {
		let text = "";
		let href = "";
		editor.getEditorState().read(() => {
			const selection = $getSelection();
			if (!$isRangeSelection(selection)) return;
			text = selection.getTextContent();
			const linkParent = $findMatchingParent(
				selection.anchor.getNode(),
				$isLinkNode,
			);
			if (linkParent) {
				href = linkParent.getURL();
				text = linkParent.getTextContent();
			}
		});
		try {
			const result = await modalRef.current?.show(text, href);
			if (result?.href) applyLink(result);
		} catch {
			// modal canceled
		}
		editor.focus();
	};

	const openLinkDialogRef = useRef(openLinkDialog);
	useEffect(() => {
		openLinkDialogRef.current = openLinkDialog;
	});

	useEffect(() => {
		return editor.registerCommand(
			OPEN_LINK_DIALOG_COMMAND,
			() => {
				void openLinkDialogRef.current();
				return true;
			},
			COMMAND_PRIORITY_EDITOR,
		);
	}, [editor]);

	function applyLink({ href, text }: { href: string; text: string }) {
		let needsToggle = false;
		editor.update(() => {
			const selection = $getSelection();
			if (!$isRangeSelection(selection)) return;
			const linkParent = $findMatchingParent(
				selection.anchor.getNode(),
				$isLinkNode,
			);
			if (linkParent) {
				$editLinkNode(linkParent.getKey(), href, text);
			} else if (selection.isCollapsed()) {
				const link = $createWikiLinkNode(href);
				link.append($createTextNode(text || href));
				selection.insertNodes([link]);
			} else {
				needsToggle = true;
			}
		});
		if (needsToggle) {
			editor.dispatchCommand(TOGGLE_LINK_COMMAND, href);
		}
	}

	const onImageMenuUpload = () => {
		imageInputRef.current?.click();
	};

	const onImageMenuByUrl = async () => {
		try {
			const src = await imageUrlModalRef.current?.show();
			if (src) editor.dispatchCommand(INSERT_IMAGE_COMMAND, { src });
		} catch {
			// dialog cancelled
		}
		editor.focus();
	};

	const onImageMenuGoogleDrive = async () => {
		try {
			const picked = await driveImagePickerRef.current?.show();
			if (picked) {
				editor.dispatchCommand(INSERT_IMAGE_COMMAND, {
					src: driveImageSrc(picked.id),
					altText: picked.name,
				});
			}
		} catch {
			// dialog cancelled or load failed
		}
		editor.focus();
	};

	const onImageFileSelected = async (
		event: React.ChangeEvent<HTMLInputElement>,
	) => {
		const file = event.target.files?.[0];
		event.target.value = "";
		if (!file?.type?.startsWith("image/")) return;
		if (!fileId) {
			console.error("No page id for image upload");
			return;
		}

		try {
			const parentId = getParentFolderId(fileId, initialFiles);
			const uploaded = (await uploadBinaryFile({ file, parentId })) as IFile;
			seedDriveBlobUrl(uploaded.id, file);
			appendToTree(queryClient, uploaded);
			editor.dispatchCommand(INSERT_IMAGE_COMMAND, {
				src: driveImageSrc(uploaded.id),
				altText: uploaded.name || file.name,
			});
		} catch (err) {
			console.error("Image upload failed", err);
			alert("Could not upload image. Please try again.");
		}
		editor.focus();
	};

	/**
	 * Opens the Google Drive file picker and inserts a link to the chosen file.
	 *
	 * What: Lazily loads Google Picker via `getDocument(apiKey)` and inserts a
	 * `WikiLinkNode` for the selected Drive file at the current selection.
	 * Why: `window.google.picker` is loaded on demand inside `gpicker.jsx`, so
	 * checking `window.google` beforehand blocked the picker from ever opening.
	 * How: Delegates loading to `getDocument(apiKey)`, inserts the link inside
	 * `editor.update()`, logs non-cancel errors, and restores editor focus.
	 */
	const onClickDrive = async (event: MouseEvent) => {
		event.preventDefault();
		try {
			const doc = await getDocument(apiKey);
			editor.update(() => {
				const selection = $getSelection();
				if (!$isRangeSelection(selection)) return;
				const link = $createWikiLinkNode(doc.href);
				link.append($createTextNode(doc.name));
				selection.insertNodes([link]);
			});
		} catch (err) {
			if (err instanceof Error && err.message === "cancel") {
				console.log("Picker canceled");
			} else {
				console.error("Google Drive picker failed", err);
			}
		}
		editor.focus();
	};

	const tableAction = (action: string) => (event: MouseEvent) => {
		event.preventDefault();
		if (action === "insertTable") {
			editor.dispatchCommand(INSERT_TABLE_COMMAND, {
				columns: "3",
				rows: "3",
				includeHeaders: { columns: false, rows: true },
			});
			return;
		}
		editor.update(() => {
			const selection = $getSelection();
			if (!$isRangeSelection(selection)) return;
			const cellNode = $findMatchingParent(
				selection.anchor.getNode(),
				$isTableCellNode,
			);
			if (!cellNode) return;

			switch (action) {
				case "removeTable":
					$getTableNodeFromLexicalNodeOrThrow(cellNode).remove();
					break;
				case "insertColumn":
					$insertTableColumnAtSelection(true);
					break;
				case "removeColumn":
					$deleteTableColumnAtSelection();
					break;
				case "insertRow":
					$insertTableRowAtSelection(true);
					break;
				case "removeRow":
					$deleteTableRowAtSelection();
					break;
				case "toggleTableHeaders": {
					const table = $getTableNodeFromLexicalNodeOrThrow(cellNode);
					const firstRow = table.getFirstChild();
					if (!$isTableRowNode(firstRow)) break;
					const cells = firstRow.getChildren().filter($isTableCellNode);
					const isHeader = cells.every(cellHasRowHeader);
					cells.forEach((cell) => {
						cell.setHeaderStyles(
							isHeader
								? TableCellHeaderStates.NO_STATUS
								: TableCellHeaderStates.ROW,
							TableCellHeaderStates.ROW,
						);
					});
					break;
				}
				default:
			}
		});
	};

	const preventMouseDown = (event: MouseEvent) => {
		event.preventDefault();
	};

	const onInsertExcalidraw = (event: MouseEvent) => {
		event.preventDefault();
		editor.dispatchCommand(INSERT_EXCALIDRAW_COMMAND, undefined);
		editor.focus();
	};

	const onInsertCollapsible = (event: MouseEvent) => {
		event.preventDefault();
		editor.dispatchCommand(INSERT_COLLAPSIBLE_COMMAND, undefined);
		editor.focus();
	};

	const onClickEmbed = async (event: MouseEvent) => {
		event.preventDefault();
		try {
			const url = await embedUrlModalRef.current?.show();
			if (url) editor.dispatchCommand(INSERT_EMBED_COMMAND, url);
		} catch {
			// dialog cancelled
		}
		editor.focus();
	};

	const applyTextStyle =
		(property: "color" | "background-color") => (value: string | null) => {
			editor.update(() => {
				const selection = $getSelection();
				if ($isRangeSelection(selection)) {
					$patchStyleText(selection, { [property]: value || null });
				}
			});
			editor.focus();
		};

	return (
		<>
			<input
				ref={imageInputRef}
				accept="image/*"
				className="hidden"
				onChange={onImageFileSelected}
				type="file"
			/>
			<EditorToolbar bare={bare} readOnly={readOnly}>
				<ToolbarGroup>
					<Hint id="toolbar" scope="editor">
						<div className="flex items-center gap-0.5">
							<ToolbarButton
								active={blockType === "h2"}
								onMouseDown={toggleBlock("h2", () => $createHeadingNode("h2"))}
								title="Heading 2 (Ctrl+Alt+2)"
							>
								<FormatHeader2Icon className={ICON_CLASS} />
							</ToolbarButton>
							<ToolbarButton
								active={blockType === "h3"}
								onMouseDown={toggleBlock("h3", () => $createHeadingNode("h3"))}
								title="Heading 3 (Ctrl+Alt+3)"
							>
								<FormatHeader3Icon className={ICON_CLASS} />
							</ToolbarButton>
							<ToolbarButton
								active={blockType === "quote"}
								onMouseDown={toggleBlock("quote", $createQuoteNode)}
								title="Quote (Ctrl+Shift+9)"
							>
								<FormatQuoteCloseIcon className={ICON_CLASS} />
							</ToolbarButton>
						</div>
					</Hint>
				</ToolbarGroup>

				<ToolbarGroup>
					<ToolbarButton
						active={formats.bold}
						onMouseDown={formatText("bold")}
						title="Bold (Ctrl+B)"
					>
						<FormatBoldIcon className={ICON_CLASS} />
					</ToolbarButton>
					<ToolbarButton
						active={formats.italic}
						onMouseDown={formatText("italic")}
						title="Italic (Ctrl+I)"
					>
						<FormatItalicIcon className={ICON_CLASS} />
					</ToolbarButton>
					<ToolbarButton
						active={formats.underline}
						onMouseDown={formatText("underline")}
						title="Underline (Ctrl+U)"
					>
						<FormatUnderlineIcon className={ICON_CLASS} />
					</ToolbarButton>
					<ToolbarButton
						active={formats.strikethrough}
						onMouseDown={formatText("strikethrough")}
						title="Strikethrough (Ctrl+Shift+X)"
					>
						<FormatStrikethroughIcon className="size-4" />
					</ToolbarButton>
					<ToolbarButton
						active={formats.code}
						onMouseDown={formatText("code")}
						title="Inline code (Ctrl+E)"
					>
						<CodeTagsIcon className={ICON_CLASS} />
					</ToolbarButton>
					<Hint id="text_colors" scope="editor">
						<div className="flex items-center gap-0.5">
							<ColorPickerButton
								activeColor={textColor}
								colors={TEXT_COLORS}
								icon={<FormatColorTextIcon className="size-4" />}
								indicatorFallback="#3c4043"
								label="Text color"
								mode="text"
								onSelectColor={applyTextStyle("color")}
								resetLabel="Default color"
								triggerClassName={toolbarToggleClass}
							/>
							<ColorPickerButton
								activeColor={highlightColor}
								colors={HIGHLIGHT_COLORS}
								icon={<FormatColorHighlightIcon className="size-4" />}
								indicatorFallback="transparent"
								label="Highlight color"
								mode="highlight"
								onSelectColor={applyTextStyle("background-color")}
								resetLabel="No highlight"
								triggerClassName={toolbarToggleClass}
							/>
						</div>
					</Hint>
				</ToolbarGroup>

				<ToolbarGroup>
					<ToolbarButton active={isLink} onMouseDown={onClickLink} title="Link (Ctrl+K)">
						<LinkIcon className={ICON_CLASS} />
					</ToolbarButton>
					<MenuTrigger>
						<Tooltip content="Image">
							<ToggleButton
								aria-label="Image"
								className={toolbarToggleClass}
								onMouseDown={preventMouseDown}
							>
								<ImageIcon className={ICON_CLASS} />
							</ToggleButton>
						</Tooltip>
						<Popover
							className="z-1000 min-w-48 rounded-md border border-edge bg-surface-paper py-1 shadow-lg outline-none"
							offset={4}
							placement="bottom start"
						>
							<Menu className="outline-none">
								<MenuItem
									className={menuItemClass}
									id="upload"
									textValue="Upload from Computer"
									onAction={onImageMenuUpload}
								>
									<UploadIcon className={MENU_ICON_CLASS} />
									Upload from Computer
								</MenuItem>
								<MenuItem
									className={menuItemClass}
									id="url"
									textValue="By URL"
									onAction={onImageMenuByUrl}
								>
									<LinkVariantIcon className={MENU_ICON_CLASS} />
									By URL
								</MenuItem>
								<MenuItem
									className={menuItemClass}
									id="drive"
									textValue="Google Drive"
									onAction={onImageMenuGoogleDrive}
								>
									<GoogleDriveIcon className={MENU_ICON_CLASS} />
									Google Drive
								</MenuItem>
							</Menu>
						</Popover>
					</MenuTrigger>
					<ToolbarButton
						onMouseDown={onInsertExcalidraw}
						title="Excalidraw drawing"
					>
						<DrawIcon className={ICON_CLASS} />
					</ToolbarButton>
					<Hint id="web_embeds" scope="editor">
						<ToolbarButton
							onMouseDown={onClickEmbed}
							title="Embed web content"
						>
							<PlayBoxOutlineIcon className={ICON_CLASS} />
						</ToolbarButton>
					</Hint>
					<ToolbarButton onMouseDown={onClickDrive} title="Google Drive file">
						<GoogleDriveIcon className={ICON_CLASS} />
					</ToolbarButton>
				</ToolbarGroup>

				<ToolbarGroup>
					<ToolbarButton
						active={blockType === "bullet"}
						onMouseDown={toggleList("bullet", INSERT_UNORDERED_LIST_COMMAND)}
						title="Bulleted list (Ctrl+Shift+8)"
					>
						<FormatListBulletedIcon className={ICON_CLASS} />
					</ToolbarButton>
					<ToolbarButton
						active={blockType === "number"}
						onMouseDown={toggleList("number", INSERT_ORDERED_LIST_COMMAND)}
						title="Numbered list (Ctrl+Shift+7)"
					>
						<FormatListNumberedIcon className={ICON_CLASS} />
					</ToolbarButton>
					<ToolbarButton
						active={blockType === "check"}
						onMouseDown={toggleList("check", INSERT_CHECK_LIST_COMMAND)}
						title="Check list"
					>
						<FormatListChecksIcon className={ICON_CLASS} />
					</ToolbarButton>
					<ToolbarButton
						active={blockType === "code"}
						onMouseDown={toggleBlock("code", () => $createCodeNode())}
						title="Code block (Ctrl+Shift+0)"
					>
						<CodeTagsIcon className={ICON_CLASS} />
					</ToolbarButton>
					<Hint id="collapsible_section" scope="editor">
						<ToolbarButton
							onMouseDown={onInsertCollapsible}
							title="Collapsible section"
						>
							<ChevronRightBoxOutlineIcon className={ICON_CLASS} />
						</ToolbarButton>
					</Hint>
				</ToolbarGroup>

				<ToolbarGroup>
					<MenuTrigger>
						<Tooltip content="Columns layout">
							<ToggleButton
								aria-label="Columns layout"
								className={toolbarToggleClass}
								onMouseDown={preventMouseDown}
							>
								<ViewColumnIcon className={ICON_CLASS} />
							</ToggleButton>
						</Tooltip>
						<Popover
							className="z-1000 min-w-56 rounded-md border border-edge bg-surface-paper py-1 shadow-lg outline-none"
							offset={4}
							placement="bottom start"
						>
							<Menu className="outline-none">
								{LAYOUT_PRESETS.map(({ label, template }) => (
									<MenuItem
										key={template}
										className={menuItemClass}
										id={template}
										textValue={label}
										onAction={() => {
											editor.dispatchCommand(INSERT_LAYOUT_COMMAND, template);
											editor.focus();
										}}
									>
										{label}
									</MenuItem>
								))}
							</Menu>
						</Popover>
					</MenuTrigger>
					<ToolbarButton
						onMouseDown={tableAction("insertTable")}
						title="Insert table"
					>
						<TableLargeIcon className={ICON_CLASS} />
					</ToolbarButton>
					{isInTable && (
						<ToolbarButton
							onMouseDown={tableAction("removeTable")}
							title="Remove table"
						>
							<TableLargeRemoveIcon className={ICON_CLASS} />
						</ToolbarButton>
					)}
					{isInTable && (
						<ToolbarButton
							onMouseDown={tableAction("insertColumn")}
							title="Insert column"
						>
							<TableColumnPlusAfterIcon className={ICON_CLASS} />
						</ToolbarButton>
					)}
					{isInTable && (
						<ToolbarButton
							onMouseDown={tableAction("removeColumn")}
							title="Remove column"
						>
							<TableColumnRemoveIcon className={ICON_CLASS} />
						</ToolbarButton>
					)}
					{isInTable && (
						<ToolbarButton
							onMouseDown={tableAction("insertRow")}
							title="Insert row"
						>
							<TableRowPlusAfterIcon className={ICON_CLASS} />
						</ToolbarButton>
					)}
					{isInTable && (
						<ToolbarButton
							onMouseDown={tableAction("removeRow")}
							title="Remove row"
						>
							<TableRowRemoveIcon className={ICON_CLASS} />
						</ToolbarButton>
					)}
					{isInTable && (
						<ToolbarButton
							onMouseDown={tableAction("toggleTableHeaders")}
							title="Toggle header row"
						>
							<PageLayoutHeaderIcon className={ICON_CLASS} />
						</ToolbarButton>
					)}
				</ToolbarGroup>
			</EditorToolbar>
			<LinkModal ref={modalRef} items={items} />
			<ImageUrlModal ref={imageUrlModalRef} />
			<EmbedUrlModal ref={embedUrlModalRef} />
			<DriveImagePickerModal ref={driveImagePickerRef} />
		</>
	);
}
