import { $insertNodeToNearestRoot } from "@lexical/utils";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import {
	$getNodeByKey,
	COMMAND_PRIORITY_EDITOR,
	createCommand,
	HISTORY_MERGE_TAG,
	type LexicalCommand,
} from "lexical";
import {
	lazy,
	Suspense,
	useCallback,
	useEffect,
	useRef,
	useState,
	type ReactNode,
} from "react";
import { seedDriveBlobUrl } from "lib/driveBlobCache";
import { useFileTree } from "lib/query/files-queries";
import { upsertFilesInTree } from "lib/query/files-cache";
import { queryClient } from "lib/query/query-client";
import type { IFile } from "types/app-state";
import type { ExcalidrawModalHandle } from "../ExcalidrawModal";
import {
	generateExcalidrawFileName,
	getSvgFileName,
	resolveExcalidrawDriveFileId,
	uploadExcalidrawDrawing,
} from "../lib/excalidrawDrive";
import { sceneJsonToSvgString } from "../lib/excalidrawExport";
import {
	ExcalidrawEditorProvider,
	type ExcalidrawModalOpenOptions,
} from "../lib/ExcalidrawEditorContext";
import {
	$createExcalidrawNode,
	$isExcalidrawNode,
	ExcalidrawNode,
} from "../nodes/ExcalidrawNode";

const LazyExcalidrawModal = lazy(() => import("../ExcalidrawModal"));

export const INSERT_EXCALIDRAW_COMMAND: LexicalCommand<void> = createCommand(
	"INSERT_EXCALIDRAW_COMMAND",
);

// Drive files are intentionally not deleted when the block is removed so other
// pages in the same wiki folder can reference the same drawing filename.

export default function ExcalidrawPlugin({
	children,
	fileId,
	pageFileName,
	syncWikiMarkdown,
}: {
	children: ReactNode;
	fileId?: string;
	pageFileName?: string;
	syncWikiMarkdown?: () => void;
}) {
	const [editor] = useLexicalComposerContext();
	const { data: initialFiles = [] } = useFileTree();
	const modalRef = useRef<ExcalidrawModalHandle | null>(null);
	const pendingOpenOptionsRef = useRef<ExcalidrawModalOpenOptions | null>(null);
	const [shouldMountModal, setShouldMountModal] = useState(false);
	const [previewVersions, setPreviewVersions] = useState<
		Record<string, number>
	>({});
	const bumpPreviewRefresh = useCallback((nodeKey: string) => {
		setPreviewVersions((prev) => ({
			...prev,
			[nodeKey]: (prev[nodeKey] ?? 0) + 1,
		}));
	}, []);

	const setModalRef = useCallback((instance: ExcalidrawModalHandle | null) => {
		modalRef.current = instance;
		if (instance && pendingOpenOptionsRef.current) {
			const pending = pendingOpenOptionsRef.current;
			pendingOpenOptionsRef.current = null;
			instance.open(pending);
		}
	}, []);

	const openModal = useCallback((options: ExcalidrawModalOpenOptions) => {
		if (modalRef.current) {
			modalRef.current.open(options);
			return;
		}
		pendingOpenOptionsRef.current = options;
		setShouldMountModal(true);
	}, []);

	const persistScene = useCallback(
		async (state: ExcalidrawModalOpenOptions & { sceneJson: string }) => {
			if (!fileId) {
				console.error("No page id for Excalidraw upload");
				return;
			}

			const jsonFileName =
				state.fileName ??
				(pageFileName
					? generateExcalidrawFileName(pageFileName)
					: generateExcalidrawFileName("page"));
			const allFiles = initialFiles as IFile[];

			try {
				const svg = await sceneJsonToSvgString(state.sceneJson);
				const svgFileName = getSvgFileName(jsonFileName);
				let svgDriveFileId: string | null = null;
				if (state.driveFileId) {
					svgDriveFileId = await resolveExcalidrawDriveFileId(
						svgFileName,
						fileId,
						allFiles,
					);
				}

				const { jsonDriveFileId, jsonFile, svgDriveFileId: savedSvgDriveFileId, svgFile } =
					await uploadExcalidrawDrawing({
						json: state.sceneJson,
						jsonDriveFileId: state.driveFileId,
						jsonFileName,
						files: allFiles,
						pageFileId: fileId,
						svg,
						svgDriveFileId,
					});

				seedDriveBlobUrl(
					savedSvgDriveFileId,
					new Blob([svg], { type: "image/svg+xml" }),
				);
				upsertFilesInTree(queryClient, [jsonFile, svgFile]);

				editor.update(
					() => {
						if (state.mode === "edit" && state.nodeKey) {
							const node = $getNodeByKey(state.nodeKey);
							if (!$isExcalidrawNode(node)) return;
							node.setSceneJson(state.sceneJson);
							node.setDriveFileId(jsonDriveFileId);
							return;
						}

						const excalidrawNode = $createExcalidrawNode({
							driveFileId: jsonDriveFileId,
							fileName: jsonFileName,
							sceneJson: state.sceneJson,
						});
						$insertNodeToNearestRoot(excalidrawNode);
					},
					{ tag: HISTORY_MERGE_TAG },
				);
				if (state.mode === "edit" && state.nodeKey) {
					bumpPreviewRefresh(state.nodeKey);
				}
				// OnChangePlugin ignores history-merge updates; persist markdown now.
				syncWikiMarkdown?.();
			} catch (err) {
				console.error("Excalidraw upload failed", err);
				alert("Could not save drawing. Please try again.");
			}
		},
		[
			bumpPreviewRefresh,
			editor,
			fileId,
			initialFiles,
			pageFileName,
			syncWikiMarkdown,
		],
	);

	const handleDiscard = useCallback(
		(_state: ExcalidrawModalOpenOptions) => {
			editor.update(() => {}, { tag: HISTORY_MERGE_TAG });
		},
		[editor],
	);

	useEffect(() => {
		if (!editor.hasNodes([ExcalidrawNode])) {
			throw new Error(
				"ExcalidrawPlugin: ExcalidrawNode not registered on editor",
			);
		}

		return editor.registerCommand(
			INSERT_EXCALIDRAW_COMMAND,
			() => {
				openModal({ mode: "insert" });
				return true;
			},
			COMMAND_PRIORITY_EDITOR,
		);
	}, [editor, openModal]);

	return (
		<ExcalidrawEditorProvider
			fileId={fileId}
			onOpenModal={openModal}
			pageFileName={pageFileName}
			syncWikiMarkdown={syncWikiMarkdown}
			previewVersions={previewVersions}
			bumpPreviewRefresh={bumpPreviewRefresh}
		>
			{children}
			{shouldMountModal ? (
				<Suspense fallback={null}>
					<LazyExcalidrawModal
						ref={setModalRef}
						onDiscard={handleDiscard}
						onSave={(state) => {
							void persistScene(state);
						}}
					/>
				</Suspense>
			) : null}
		</ExcalidrawEditorProvider>
	);
}
