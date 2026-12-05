import {
	cloneHintMap,
	mergeHintData,
	parseHintAppConfig,
} from "components/gsuite-components/hint";
import { Event } from "components/Tracking";
import { createFile, createNewWiki } from "db";
import { OVERVIEW_NAME, OVERVIEW_VALUE } from "lib/constants";
import { hints } from "lib/constants/hints";
import {
	createAppDataFile,
	downloadFile,
	getFolderId,
	listAppDataFiles,
	listFilesChunked as listFiles,
} from "lib/gdrive";
import { findGwikiFiles } from "lib/migration/findGwikiFiles";
import { queryClient } from "lib/query/query-client";
import { queryKeys } from "lib/query/query-keys";
import { isUndefined } from "lodash";
import { setAppState } from "store/app-store";

let postSignInInitStarted = false;

export function resetPostSignInInit() {
	postSignInInitStarted = false;
}

/**
 * Loads the user's root Drive folder and file tree in parallel while
 * deduplicating against any concurrent `useFileTree()` query.
 *
 * What: Resolves `getFolderId()` and `queryKeys.filesTree` concurrently,
 * runs legacy `.gwiki` migration if needed, and creates the initial root wiki
 * for brand-new accounts.
 * Why: Eliminates the sequential `getFolderId -> listFiles` waterfall and
 * prevents a duplicate full Drive crawl alongside `useFileTree()` on sign-in.
 * How: Uses `queryClient.fetchQuery` on `queryKeys.filesTree` (`staleTime: 0`)
 * so TanStack Query shares an active in-flight fetch with `useFileTree()`.
 */
async function initFiles() {
	const rootFolderPromise = getFolderId();
	const filesPromise = queryClient
		.fetchQuery({
			queryKey: queryKeys.filesTree,
			queryFn: () => listFiles(""),
			staleTime: 0,
		})
		.then((files) => ({ ok: true as const, files }))
		.catch((err: unknown) => ({ ok: false as const, err }));

	const rootFolderId = await rootFolderPromise;
	if (rootFolderId) {
		const filesResult = await filesPromise;
		if (!filesResult.ok) {
			const message =
				filesResult.err instanceof Error
					? filesResult.err.message
					: String(filesResult.err);
			alert(`Couldn't load files: ${message}`);
			return;
		}
		try {
			const migratedFiles = await migrateLegacyGwikiFiles(filesResult.files);
			if (migratedFiles !== filesResult.files) {
				queryClient.setQueryData(queryKeys.filesTree, migratedFiles);
			}
			queryClient.setQueryData(queryKeys.rootFolderId, rootFolderId);
		} catch (err: unknown) {
			const message = err instanceof Error ? err.message : String(err);
			alert(`Couldn't load files: ${message}`);
		}
		return;
	}

	await filesPromise;

	const newRootFolderId = await createNewWiki({});
	if (!newRootFolderId) {
		throw new Error("Failed to create root wiki folder");
	}
	await createFile(OVERVIEW_NAME, newRootFolderId, OVERVIEW_VALUE);
	Event("Activation", "First Wiki Created");
	await initFiles();
}

/**
 * One-time batch migration of legacy Slate `.gwiki` files to Markdown.
 * Runs whenever the loaded file list still contains `.gwiki` files and
 * returns a freshly loaded list afterwards.
 */
async function migrateLegacyGwikiFiles(
	files: Awaited<ReturnType<typeof listFiles>>,
) {
	const targets = findGwikiFiles(files);
	if (targets.length === 0) {
		return files;
	}

	console.log(`Migrating ${targets.length} .gwiki file(s) to Markdown`);
	setAppState({
		migration: { done: 0, running: true, total: targets.length },
	});
	try {
		const { migrateGwikiFiles } = await import(
			"lib/migration/migrateGwikiFiles"
		);
		const result = await migrateGwikiFiles(targets, (done, total) =>
			setAppState({ migration: { done, running: true, total } }),
		);
		if (result.failed.length > 0) {
			alert(
				`${result.failed.length} page(s) couldn't be converted to Markdown. They were skipped – reloading the page will retry.`,
			);
		}
		return await listFiles();
	} finally {
		setAppState({ migration: null });
	}
}

/**
 * Initializes the user's onboarding hints from Google Drive `appDataFolder/hints.json`.
 *
 * Creates an empty JSON config file for new users via `createAppDataFile` (so it never
 * enters the user's wiki tree), or downloads and merges existing read-states for returning
 * users. Catches errors internally so a hint storage issue never blocks sign-in.
 */
async function initHints() {
	try {
		const appDataFolderList = await listAppDataFiles();
		const hintsProps = appDataFolderList.find(
			(file: { name?: string; id: string }) => file.name === "hints.json",
		);

		if (isUndefined(hintsProps)) {
			const hintsFileId = await createAppDataFile("hints.json", {});
			setAppState({
				hints: cloneHintMap(hints),
				hintsFileId,
				hintCounter: 0,
			});
			return;
		}

		const rawHintsAppData = await downloadFile(hintsProps.id);
		const hintsAppData = parseHintAppConfig(rawHintsAppData);
		setAppState({
			hints: mergeHintData(hints, hintsAppData),
			hintsFileId: hintsProps.id,
			hintCounter: 0,
		});
	} catch (error) {
		console.error("Failed to initialize hints", error);
	}
}

export async function runPostSignInInit() {
	if (postSignInInitStarted) {
		return;
	}

	postSignInInitStarted = true;

	try {
		await Promise.all([initFiles(), initHints()]);
	} catch (error) {
		postSignInInitStarted = false;
		throw error;
	}
}
