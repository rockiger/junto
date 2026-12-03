import { $isLinkNode, AutoLinkNode, LinkNode } from "@lexical/link";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { $dfs, mergeRegister } from "@lexical/utils";
import { getFileDescription } from "lib/gdrive";
import { $getNodeByKey, $getRoot } from "lexical";
import { useEffect } from "react";
import { classifyLinkUrl, googleIconUrlForMime } from "../lib/classifyLinkUrl";
import { decorateDriveLink } from "../lib/decorateDriveLink";
import { WikiLinkNode } from "../nodes/WikiLinkNode";

const iconCache = new Map();
const pendingFetches = new Map();

async function resolveDriveFileIcon(fileId) {
	if (iconCache.has(fileId)) {
		return iconCache.get(fileId);
	}

	const file = await getFileDescription(fileId);
	const iconUrl =
		file?.iconLink ||
		(file?.mimeType
			? googleIconUrlForMime(file.mimeType)
			: googleIconUrlForMime("application/octet-stream"));

	iconCache.set(fileId, iconUrl);
	return iconUrl;
}

function $getAllLinkNodes() {
	const links = [];
	for (const { node } of $dfs($getRoot())) {
		if ($isLinkNode(node)) {
			links.push(node);
		}
	}
	return links;
}

function fetchDriveFileIcon(fileId, onResolved) {
	if (iconCache.has(fileId)) {
		onResolved(fileId, iconCache.get(fileId));
		return;
	}
	if (pendingFetches.has(fileId)) {
		pendingFetches.get(fileId).push(onResolved);
		return;
	}

	pendingFetches.set(fileId, [onResolved]);
	resolveDriveFileIcon(fileId)
		.then((iconUrl) => {
			const waiters = pendingFetches.get(fileId) || [];
			pendingFetches.delete(fileId);
			for (const waiter of waiters) {
				waiter(fileId, iconUrl);
			}
		})
		.catch(() => {
			pendingFetches.delete(fileId);
		});
}

/**
 * Keeps Google Drive link icons in sync and resolves MIME-specific icons for
 * `drive.google.com/file/...` URLs via the Drive API (presentation only).
 *
 * What: Decorates Drive link nodes on initial mount and whenever link nodes
 * (`WikiLinkNode`, `LinkNode`, `AutoLinkNode`) are created or updated.
 * Why: Replacing a full-document `$dfs($getRoot())` scan on every editor update
 * with node-level mutation listeners eliminates O(N) traversal per keystroke.
 * How: Tracks link node keys by Drive fileId, decorates mutated keys directly,
 * and updates matching DOM anchors when async Drive icon lookups resolve.
 */
export default function GoogleDriveLinkPlugin() {
	const [editor] = useLexicalComposerContext();

	useEffect(() => {
		let disposed = false;
		const keysByFileId = new Map();
		const fileIdByKey = new Map();

		const untrackKey = (key) => {
			const prevFileId = fileIdByKey.get(key);
			if (!prevFileId) return;
			fileIdByKey.delete(key);
			const keySet = keysByFileId.get(prevFileId);
			if (keySet) {
				keySet.delete(key);
				if (keySet.size === 0) {
					keysByFileId.delete(prevFileId);
				}
			}
		};

		const trackKeyFileId = (key, fileId) => {
			const prevFileId = fileIdByKey.get(key);
			if (prevFileId === fileId) return;
			untrackKey(key);
			if (!fileId) return;
			fileIdByKey.set(key, fileId);
			let keySet = keysByFileId.get(fileId);
			if (!keySet) {
				keySet = new Set();
				keysByFileId.set(fileId, keySet);
			}
			keySet.add(key);
		};

		const applyIconToFileLinks = (fileId, iconUrl) => {
			if (disposed) return;
			const trackedKeys = keysByFileId.get(fileId);
			if (!trackedKeys || trackedKeys.size === 0) return;

			editor.getEditorState().read(() => {
				for (const key of trackedKeys) {
					const node = $getNodeByKey(key);
					if (!$isLinkNode(node)) continue;
					const nodeInfo = classifyLinkUrl(node.getURL());
					if (nodeInfo?.fileId !== fileId) continue;
					const anchor = editor.getElementByKey(key);
					if (anchor) {
						anchor.style.setProperty("--drive-link-icon", `url("${iconUrl}")`);
					}
				}
			});
		};

		const decorateLinkNode = (link) => {
			const key = link.getKey();
			const dom = editor.getElementByKey(key);
			if (!dom) return;

			const info = decorateDriveLink(dom, link.getURL());
			if (!info?.needsFetch || !info.fileId) {
				untrackKey(key);
				return;
			}

			trackKeyFileId(key, info.fileId);
			fetchDriveFileIcon(info.fileId, applyIconToFileLinks);
		};

		const decorateAllLinks = () => {
			editor.getEditorState().read(() => {
				for (const link of $getAllLinkNodes()) {
					decorateLinkNode(link);
				}
			});
		};

		const decorateLinkKeys = (keys) => {
			editor.getEditorState().read(() => {
				for (const key of keys) {
					const node = $getNodeByKey(key);
					if ($isLinkNode(node)) {
						decorateLinkNode(node);
					}
				}
			});
		};

		const handleLinkMutations = (mutatedNodes) => {
			const keysToDecorate = [];
			for (const [key, mutation] of mutatedNodes) {
				if (mutation === "destroyed") {
					untrackKey(key);
				} else {
					keysToDecorate.push(key);
				}
			}
			if (keysToDecorate.length > 0) {
				decorateLinkKeys(keysToDecorate);
			}
		};

		decorateAllLinks();

		const listeners = [];
		if (editor.hasNodes([WikiLinkNode])) {
			listeners.push(
				editor.registerMutationListener(WikiLinkNode, handleLinkMutations),
			);
		}
		if (editor.hasNodes([LinkNode])) {
			listeners.push(
				editor.registerMutationListener(LinkNode, handleLinkMutations),
			);
		}
		if (editor.hasNodes([AutoLinkNode])) {
			listeners.push(
				editor.registerMutationListener(AutoLinkNode, handleLinkMutations),
			);
		}

		const unregister = mergeRegister(...listeners);
		return () => {
			disposed = true;
			unregister();
			keysByFileId.clear();
			fileIdByKey.clear();
		};
	}, [editor]);

	return null;
}
