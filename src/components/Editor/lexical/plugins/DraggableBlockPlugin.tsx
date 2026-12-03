import { $createListItemNode } from "@lexical/list";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import clsx from "clsx";
import { Hint, showHint } from "components/gsuite-components/hint";
import {
	$createParagraphNode,
	$createTextNode,
	$getNearestNodeFromDOMNode,
	$getNodeByKey,
	$getRoot,
	$isParagraphNode,
	$isTextNode,
	type LexicalNode,
	type NodeKey,
} from "lexical";
import DragVerticalIcon from "mdi-react/DragVerticalIcon";
import PlusIcon from "mdi-react/PlusIcon";
import {
	type MouseEvent as ReactMouseEvent,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import { useAppStore } from "store/app-store";
import type { EmbedUrlModalHandle } from "../embed-url-modal";
import { EmbedUrlModal } from "../embed-url-modal";
import type { ImageUrlModalHandle } from "../image-url-modal";
import { ImageUrlModal } from "../image-url-modal";
import { $isCheckListItem } from "./draggableBlock/checkListDragUtils";
import { WikiDraggableBlockPlugin } from "./draggableBlock/WikiDraggableBlockPlugin";
import "./DraggableBlockPlugin.css";
import {
	PageWidthIcon,
	PageWidthPicker,
	pageWidthIconProps,
} from "components/pageWidth/PageWidthPicker";
import type { PageWidth } from "lib/pageWidth";
import { $effectiveBlockWidth, $setBlockWidth } from "../blockWidth";
import {
	filterWikiComponentPickerOptions,
	getWikiBaseOptions,
	getWikiDynamicOptions,
	type WikiComponentPickerOption,
} from "./wikiComponentPickerOptions";

const DRAGGABLE_BLOCK_MENU_CLASSNAME = "draggable-block-menu";
const BLOCK_WIDTH_CONTROL_CLASSNAME = "lexical-block-width-control";

type PickerState = {
	insertBefore: boolean;
	targetNodeKey: NodeKey;
};

function isOnMenu(element: HTMLElement): boolean {
	return !!element.closest(
		`.${DRAGGABLE_BLOCK_MENU_CLASSNAME}, .${BLOCK_WIDTH_CONTROL_CLASSNAME}`,
	);
}

export interface DraggableBlockPluginProps {
	anchorElem: HTMLElement;
	pageWidth: PageWidth;
}

export default function DraggableBlockPlugin({
	anchorElem,
	pageWidth,
}: DraggableBlockPluginProps) {
	const [editor] = useLexicalComposerContext();
	const menuRef = useRef<HTMLDivElement>(null);
	const targetLineRef = useRef<HTMLDivElement>(null);
	const pickerRef = useRef<HTMLDivElement>(null);
	const searchInputRef = useRef<HTMLInputElement>(null);
	const imageUrlModalRef = useRef<ImageUrlModalHandle>(null);
	const embedUrlModalRef = useRef<EmbedUrlModalHandle>(null);
	const [draggableElement, setDraggableElement] = useState<HTMLElement | null>(
		null,
	);
	const [fallbackBlockElem, setFallbackBlockElem] =
		useState<HTMLElement | null>(null);
	const [isSlashHintOpen, setIsSlashHintOpen] = useState(false);
	const hints = useAppStore((state) => state.hints);
	const hintCounter = useAppStore((state) => state.hintCounter);
	const isSlashHintActive = showHint(
		"slash_command",
		hints.editor,
		hintCounter,
	);
	const [pickerState, setPickerState] = useState<PickerState | null>(null);
	const [isPickerOpen, setIsPickerOpen] = useState(false);
	const [queryString, setQueryString] = useState("");
	const [highlightedIndex, setHighlightedIndex] = useState(0);
	const [pickerPosition, setPickerPosition] = useState<{
		left: number;
		top: number;
	} | null>(null);
	const [blockWidthTarget, setBlockWidthTarget] = useState<{
		key: NodeKey;
		width: PageWidth;
	} | null>(null);
	const [widthPicker, setWidthPicker] = useState<{
		key: NodeKey;
		width: PageWidth;
	} | null>(null);

	const onInsertImage = useCallback(async () => {
		try {
			return await imageUrlModalRef.current?.show();
		} catch {
			return undefined;
		}
	}, []);

	const onInsertEmbed = useCallback(async () => {
		try {
			return await embedUrlModalRef.current?.show();
		} catch {
			return undefined;
		}
	}, []);

	const options = useMemo(() => {
		const baseOptions = getWikiBaseOptions(
			editor,
			onInsertImage,
			onInsertEmbed,
		);
		if (!queryString) return baseOptions;

		return [
			...getWikiDynamicOptions(editor, queryString),
			...filterWikiComponentPickerOptions(baseOptions, queryString),
		];
	}, [editor, onInsertEmbed, onInsertImage, queryString]);

	useEffect(() => {
		if (isPickerOpen) {
			searchInputRef.current?.focus();
		}
	}, [isPickerOpen]);

	useEffect(() => {
		if (!isPickerOpen || !options.length) return;
		setHighlightedIndex((current) =>
			Math.min(current, Math.max(options.length - 1, 0)),
		);
	}, [isPickerOpen, options.length]);

	useEffect(() => {
		if (!isPickerOpen) return;

		const handleClickOutside = (event: globalThis.MouseEvent) => {
			const target = event.target as Node | null;
			if (
				pickerRef.current?.contains(target) ||
				menuRef.current?.contains(target)
			) {
				return;
			}
			setIsPickerOpen(false);
			setPickerState(null);
		};

		document.addEventListener("mousedown", handleClickOutside);
		return () => document.removeEventListener("mousedown", handleClickOutside);
	}, [isPickerOpen]);

	const selectOption = useCallback(
		(option: WikiComponentPickerOption) => {
			if (!pickerState) {
				setIsPickerOpen(false);
				return;
			}

			setIsPickerOpen(false);
			const isAsyncModalOption =
				option.key === "image" || option.key === "embed";

			editor.update(() => {
				const node = $getNodeByKey(pickerState.targetNodeKey);
				if (!node) return;

				if ($isCheckListItem(node)) {
					const newItem = $createListItemNode();
					const paragraph = $createParagraphNode();
					paragraph.append($createTextNode(""));
					newItem.append(paragraph);

					if (pickerState.insertBefore) {
						node.insertBefore(newItem);
					} else {
						node.insertAfter(newItem);
					}

					paragraph.select();
					option.onSelect(queryString);
					return;
				}

				const placeholder = $createParagraphNode();
				const textNode = $createTextNode("");
				placeholder.append(textNode);

				if (pickerState.insertBefore) {
					node.insertBefore(placeholder);
				} else {
					node.insertAfter(placeholder);
				}

				textNode.select();
				option.onSelect(queryString);

				if (!isAsyncModalOption) {
					const latestPlaceholder = placeholder.getLatest();
					if ($isParagraphNode(latestPlaceholder)) {
						const onlyChild = latestPlaceholder.getFirstChild();
						if (
							$isTextNode(onlyChild) &&
							onlyChild.getTextContent().length === 0 &&
							latestPlaceholder.getChildrenSize() === 1
						) {
							latestPlaceholder.remove();
						}
					}
				}
			});
		},
		[editor, pickerState, queryString],
	);

	useEffect(() => {
		if (!isPickerOpen || !options.length) return;

		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "ArrowDown") {
				event.preventDefault();
				setHighlightedIndex((index) =>
					index + 1 >= options.length ? 0 : index + 1,
				);
			} else if (event.key === "ArrowUp") {
				event.preventDefault();
				setHighlightedIndex((index) =>
					index - 1 < 0 ? options.length - 1 : index - 1,
				);
			} else if (event.key === "Enter") {
				event.preventDefault();
				const option = options[highlightedIndex];
				if (option) selectOption(option);
			} else if (event.key === "Escape") {
				event.preventDefault();
				setIsPickerOpen(false);
				setPickerState(null);
			}
		};

		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [isPickerOpen, options, selectOption]);

	useEffect(() => {
		if (!draggableElement) {
			setBlockWidthTarget(null);
			return;
		}
		editor.read(() => {
			const root = $getRoot();
			let top: LexicalNode | null =
				$getNearestNodeFromDOMNode(draggableElement);
			while (top !== null && top.getParent() !== root) {
				top = top.getParent();
			}
			if (!top) {
				setBlockWidthTarget(null);
				return;
			}
			setBlockWidthTarget({
				key: top.getKey(),
				width: $effectiveBlockWidth(top, pageWidth),
			});
		});
	}, [draggableElement, editor, pageWidth]);

	useEffect(() => {
		if (!widthPicker) return;

		const handleClickOutside = (event: globalThis.MouseEvent) => {
			const target = event.target;
			if (
				target instanceof Element &&
				target.closest(`.${BLOCK_WIDTH_CONTROL_CLASSNAME}`)
			) {
				return;
			}
			setWidthPicker(null);
		};

		document.addEventListener("mousedown", handleClickOutside);
		return () => document.removeEventListener("mousedown", handleClickOutside);
	}, [widthPicker]);

	const openWidthPicker = (event: ReactMouseEvent<HTMLButtonElement>) => {
		event.preventDefault();
		event.stopPropagation();
		if (!blockWidthTarget) return;
		setWidthPicker({
			key: blockWidthTarget.key,
			width: blockWidthTarget.width,
		});
	};

	const selectBlockWidth = (nextWidth: PageWidth) => {
		if (!widthPicker) return;
		let nextKey = widthPicker.key;
		editor.update(() => {
			const node = $getNodeByKey(widthPicker.key);
			if (!node) return;
			const updatedKey = $setBlockWidth(node, nextWidth, pageWidth);
			if (updatedKey) nextKey = updatedKey;
		});
		setWidthPicker((current) =>
			current ? { ...current, key: nextKey, width: nextWidth } : current,
		);
		setBlockWidthTarget((current) =>
			current ? { ...current, key: nextKey, width: nextWidth } : current,
		);
	};

	/**
	 * Reveals the block "+" menu next to the first editor block while the
	 * `slash_command` onboarding hint is active so new users discover the
	 * hover-only gutter control without needing to hover first.
	 */
	useEffect(() => {
		if (!isSlashHintActive) {
			setFallbackBlockElem(null);
			setIsSlashHintOpen(false);
			return;
		}

		const resolveFirstBlock = () => {
			const firstChild = editor.getRootElement()?.firstElementChild;
			setFallbackBlockElem(
				firstChild instanceof HTMLElement ? firstChild : null,
			);
		};

		resolveFirstBlock();
		return editor.registerUpdateListener(() => {
			resolveFirstBlock();
		});
	}, [editor, isSlashHintActive]);

	const openComponentPicker = (event: ReactMouseEvent<HTMLButtonElement>) => {
		event.preventDefault();
		event.stopPropagation();
		const targetBlockElem = draggableElement ?? fallbackBlockElem;
		if (!targetBlockElem) return;

		let targetNodeKey: NodeKey | null = null;
		editor.read(() => {
			const resolvedNode = $getNearestNodeFromDOMNode(targetBlockElem);
			if (resolvedNode) {
				targetNodeKey = resolvedNode.getKey();
			}
		});

		if (!targetNodeKey) return;

		const insertBefore = event.altKey || event.ctrlKey;
		const rect = menuRef.current?.getBoundingClientRect();
		setPickerPosition(
			rect
				? {
						left: rect.left + rect.width + window.scrollX + 8,
						top: rect.top + window.scrollY,
					}
				: null,
		);
		setPickerState({ insertBefore, targetNodeKey });
		setQueryString("");
		setHighlightedIndex(0);
		setIsPickerOpen(true);
	};

	// Optisch an der rechten oberen Ecke des Blocks, aber als Geschwister
	// des Editors. Liegt die Schaltfläche im Block, entfernt Lexical sie
	// beim nächsten Klick und removeChild wirft.
	const widthIcon = pageWidthIconProps(
		widthPicker?.width ?? blockWidthTarget?.width ?? pageWidth,
	);
	const widthHostKey = widthPicker?.key ?? blockWidthTarget?.key ?? null;
	const widthHost = widthHostKey ? editor.getElementByKey(widthHostKey) : null;
	const widthControlRef = useRef<HTMLDivElement>(null);

	useLayoutEffect(() => {
		const control = widthControlRef.current;
		const host = widthHost;
		if (!control || !host) return;

		let rafId: number | null = null;

		const place = () => {
			if (!host.isConnected) return;
			const hostRect = host.getBoundingClientRect();
			const anchorRect = anchorElem.getBoundingClientRect();
			const top = hostRect.top - anchorRect.top + 8;
			const left =
				hostRect.right - anchorRect.left - (control.offsetWidth || 20) - 8;
			control.style.transform = `translate(${left}px, ${top}px)`;
		};

		const schedulePlace = () => {
			if (rafId !== null) return;
			rafId = requestAnimationFrame(() => {
				rafId = null;
				place();
			});
		};

		place();
		const root = editor.getRootElement();
		root?.addEventListener("scroll", schedulePlace, { passive: true });
		window.addEventListener("resize", schedulePlace);
		const unregister = editor.registerUpdateListener(() => {
			schedulePlace();
		});
		return () => {
			if (rafId !== null) {
				cancelAnimationFrame(rafId);
			}
			root?.removeEventListener("scroll", schedulePlace);
			window.removeEventListener("resize", schedulePlace);
			unregister();
		};
	}, [anchorElem, editor, widthHost, widthPicker]);

	return (
		<>
			<ImageUrlModal ref={imageUrlModalRef} />
			<EmbedUrlModal ref={embedUrlModalRef} />
			{widthHost
				? createPortal(
						<div
							ref={widthControlRef}
							className={BLOCK_WIDTH_CONTROL_CLASSNAME}
						>
							<button
								type="button"
								className="lexical-block-width-button"
								title="Block width"
								onClick={openWidthPicker}
							>
								<PageWidthIcon
									columnWidth={widthIcon.columnWidth}
									columnX={widthIcon.columnX}
									size={16}
								/>
							</button>
							{widthPicker ? (
								<div className="lexical-block-width-popover">
									<PageWidthPicker
										groupLabel="Block width"
										pageWidth={widthPicker.width}
										onPageWidthChange={selectBlockWidth}
									/>
								</div>
							) : null}
						</div>,
						anchorElem,
					)
				: null}
			{isPickerOpen && pickerPosition
				? createPortal(
						<div
							ref={pickerRef}
							className="draggable-block-component-picker"
							style={{
								left: pickerPosition.left,
								position: "absolute",
								top: pickerPosition.top,
								zIndex: 1000,
							}}
						>
							<input
								ref={searchInputRef}
								className="draggable-block-component-picker-search"
								placeholder="Filter blocks..."
								value={queryString}
								onChange={(event) => setQueryString(event.target.value)}
							/>
							<ul className="draggable-block-component-picker-list">
								{options.map((option, index) => (
									<li key={option.key}>
										<button
											type="button"
											className={clsx(
												"draggable-block-component-picker-item",
												highlightedIndex === index &&
													"draggable-block-component-picker-item--selected",
											)}
											onClick={() => {
												setHighlightedIndex(index);
												selectOption(option);
											}}
											onMouseEnter={() => setHighlightedIndex(index)}
										>
											{option.icon}
											<span>{option.title}</span>
										</button>
									</li>
								))}
							</ul>
						</div>,
						document.body,
					)
				: null}
			<WikiDraggableBlockPlugin
				anchorElem={anchorElem}
				fallbackBlockElem={isSlashHintActive ? fallbackBlockElem : null}
				isOnMenu={isOnMenu}
				lockMenu={isSlashHintOpen || isPickerOpen}
				menuComponent={
					<div ref={menuRef} className={DRAGGABLE_BLOCK_MENU_CLASSNAME}>
						<Hint
							id="slash_command"
							onOpenChange={setIsSlashHintOpen}
							scope="editor"
						>
							<button
								type="button"
								className="draggable-block-add"
								title="Click to add below (Ctrl+click to add above)"
								onClick={openComponentPicker}
							>
								<PlusIcon
									aria-hidden
									className="size-4 text-fg-muted opacity-60"
								/>
							</button>
						</Hint>
						<DragVerticalIcon
							aria-hidden
							className="size-4 text-fg-muted opacity-60"
						/>
					</div>
				}
				menuRef={menuRef}
				onElementChanged={setDraggableElement}
				targetLineComponent={
					<div ref={targetLineRef} className="draggable-block-target-line" />
				}
				targetLineRef={targetLineRef}
			/>
		</>
	);
}
