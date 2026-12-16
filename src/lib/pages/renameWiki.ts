/**
 * Wiki-Rename-Logik für benannte Wikis (ohne „My Wiki“).
 *
 * Was: Validiert neue Wiki-Namen, ermittelt das umbenennbare Ziel-Paar aus
 * Overview-Datei und Root-Ordner und führt das koordinierte Umbenennen in
 * Google Drive sowie im TanStack-Query-Cache aus.
 * Warum: Ein Wiki speichert seinen Namen redundant in `rootFolder.name` und
 * `overviewFile.properties.pageName`; beides muss gemeinsam geprüft, synchron
 * aktualisiert und bei Teilfehlern sauber zurückgerollt werden.
 * Wie: Prüft UTF-8-Byte-Grenzen der Drive Custom Properties (max. 124 Bytes
 * für Key + Value), benennt zuerst den Ordner um (strengere Berechtigung),
 * aktualisiert anschließend `properties.pageName` und patcht erst nach Erfolg
 * beide Cache-Einträge.
 */

import type { QueryClient } from "@tanstack/react-query";
import { OVERVIEW_NAME } from "lib/constants";
import { renameFile, updateMetadata } from "lib/gdrive";
import { patchFileCaches } from "lib/query/files-cache";
import { queryClient as defaultQueryClient } from "lib/query/query-client";
import type { IFile } from "types/app-state";

const DRIVE_PROPERTY_MAX_BYTES = 124;
const PAGE_NAME_PROPERTY_KEY = "pageName";
const utf8Encoder = new TextEncoder();

/** Maximale UTF-8-Bytelänge für den Wiki-Namen in `properties.pageName`. */
export const MAX_WIKI_NAME_BYTES =
	DRIVE_PROPERTY_MAX_BYTES - utf8Encoder.encode(PAGE_NAME_PROPERTY_KEY).length;

export type WikiNameValidationResult =
	| { ok: true; name: string }
	| { ok: false; reason: "empty" | "too-long"; maxBytes: number };

export type RenamableWikiTarget = {
	overviewFile: IFile;
	rootFolder: IFile;
	currentName: string;
};

export type RenameWikiDeps = {
	renameFolder: (folderId: string, nextName: string) => Promise<unknown>;
	updateOverviewMetadata: (
		fileId: string,
		metadata: { properties: { pageName: string } },
	) => Promise<unknown>;
	queryClient: QueryClient;
};

const defaultDeps: RenameWikiDeps = {
	renameFolder: async (folderId, nextName) => renameFile(folderId, nextName),
	updateOverviewMetadata: async (fileId, metadata) =>
		updateMetadata(fileId, metadata),
	queryClient: defaultQueryClient,
};

/**
 * Validiert einen eingegebenen Wiki-Namen gegen Leerwerte und das Google-Drive-
 * Bytelimit für Custom Properties.
 *
 * Was: Trimmt die Eingabe und prüft auf nicht-leeren String sowie UTF-8-Länge.
 * Warum: Ein leerer `pageName` würde das Wiki aus Sidebar/Wiki-Liste entfernen,
 * und ein zu langer Wert (> 116 Bytes) wird von der Google Drive API abgelehnt.
 * How/Wie: Nutzt `TextEncoder`, um die exakte UTF-8-Bytelänge inkl. Umlauten
 * und Emojis zu bestimmen.
 */
export function validateWikiName(rawName: string): WikiNameValidationResult {
	const name = rawName.trim();
	if (!name) {
		return { ok: false, reason: "empty", maxBytes: MAX_WIKI_NAME_BYTES };
	}
	if (utf8Encoder.encode(name).length > MAX_WIKI_NAME_BYTES) {
		return { ok: false, reason: "too-long", maxBytes: MAX_WIKI_NAME_BYTES };
	}
	return { ok: true, name };
}

/**
 * Liefert Fehlermeldungen für ungültige Wiki-Namen in der Dialog-UI.
 *
 * Was: Übersetzt das Validierungsergebnis in einen kurzen Hinweistext.
 * Warum: Hält die Fehlermeldungen konsistent zwischen Validierung und Formular.
 * Wie: Gibt `null` bei gültigen Namen zurück, sonst den passenden Text.
 */
export function wikiNameValidationMessage(
	result: WikiNameValidationResult,
): string | null {
	if (result.ok) {
		return null;
	}
	if (result.reason === "empty") {
		return "Wiki name cannot be empty.";
	}
	return `Wiki name is too long (max ${result.maxBytes} bytes in Google Drive).`;
}

/**
 * Prüft, ob `fileId` die Overview-Seite eines umbenennbaren Wikis ist (ohne
 * „My Wiki“) und gibt Overview-Datei plus Root-Ordner zurück.
 *
 * Was: Löst das Ziel-Paar für den „Rename wiki“-Flow aus dem File-Tree auf.
 * Warum: „My Wiki“, normale Seiten und Wikis ohne Ordner-Umbenennungsrechte
 * sollen den Menüpunkt nicht anzeigen.
 * Wie: Prüft `OVERVIEW_NAME`, Ausschluss von `myRootFolderId`, vorhandenes
 * `properties.pageName`, Existenz des Root-Ordners sowie `canEdit` auf der
 * Overview-Datei und `canRename` auf dem Root-Ordner.
 */
export function getRenamableWikiTarget(
	fileId: string,
	files: readonly IFile[],
	myRootFolderId: string | null,
): RenamableWikiTarget | null {
	const overviewFile = files.find((file) => file.id === fileId);
	if (!overviewFile || overviewFile.name !== OVERVIEW_NAME) {
		return null;
	}

	const rootFolderId = overviewFile.parents?.[0];
	if (!rootFolderId || rootFolderId === myRootFolderId) {
		return null;
	}

	const currentName = overviewFile.properties?.pageName;
	if (typeof currentName !== "string" || !currentName.trim()) {
		return null;
	}

	const rootFolder = files.find((file) => file.id === rootFolderId);
	if (!rootFolder) {
		return null;
	}

	if (
		!overviewFile.capabilities?.canEdit ||
		!rootFolder.capabilities?.canRename
	) {
		return null;
	}

	return {
		overviewFile,
		rootFolder,
		currentName,
	};
}

/**
 * Benennt ein Wiki in Google Drive und im lokalen Query-Cache um.
 *
 * Was: Aktualisiert sowohl den Drive-Ordnernamen als auch `properties.pageName`
 * auf der Overview-Datei und synchronisiert danach alle lokalen File-Caches.
 * Warum: Beide Objekte müssen synchron bleiben, damit Google Drive, Sidebar,
 * Wiki-Liste, Breadcrumbs und Page-Header denselben Namen zeigen.
 * Wie: Validiert zuerst den Namen, ruft dann `renameFolder` und danach
 * `updateOverviewMetadata` auf. Schlägt der zweite Request fehl, wird der
 * Ordnername best-effort zurückgesetzt, bevor der Fehler weitergereicht wird.
 */
export async function executeWikiRename(
	target: RenamableWikiTarget,
	rawNextName: string,
	deps: Partial<RenameWikiDeps> = {},
): Promise<string> {
	const validation = validateWikiName(rawNextName);
	if (!validation.ok) {
		throw new Error(
			wikiNameValidationMessage(validation) ?? "Invalid wiki name.",
		);
	}

	const nextName = validation.name;
	if (nextName === target.currentName && target.rootFolder.name === nextName) {
		return nextName;
	}

	const { renameFolder, updateOverviewMetadata, queryClient } = {
		...defaultDeps,
		...deps,
	};

	const previousFolderName = target.rootFolder.name;
	await renameFolder(target.rootFolder.id, nextName);

	try {
		await updateOverviewMetadata(target.overviewFile.id, {
			properties: { pageName: nextName },
		});
	} catch (err) {
		if (previousFolderName && previousFolderName !== nextName) {
			await renameFolder(target.rootFolder.id, previousFolderName).catch(
				() => {},
			);
		}
		throw err;
	}

	patchFileCaches(queryClient, { name: nextName }, target.rootFolder.id);
	patchFileCaches(
		queryClient,
		{
			properties: {
				...target.overviewFile.properties,
				pageName: nextName,
			},
		},
		target.overviewFile.id,
	);

	return nextName;
}

/**
 * Extrahiert eine nutzerfreundliche Fehlermeldung aus Drive-/JS-Fehlern.
 *
 * Was: Formatiert unbekannte `catch`-Werte für die Fehleranzeige im Dialog.
 * Warum: GAPI-Fehler liefern häufig ein verschachteltes `result.error.message`
 * statt einer Standard-`Error`-Instanz.
 * Wie: Liest `Error.message` oder GAPI-`result.error.message` mit Fallback.
 */
export function renameWikiErrorMessage(caught: unknown): string {
	if (caught instanceof Error && caught.message) {
		return caught.message;
	}
	if (caught && typeof caught === "object") {
		const gapiMessage = (
			caught as { result?: { error?: { message?: unknown } } }
		).result?.error?.message;
		if (typeof gapiMessage === "string" && gapiMessage) {
			return gapiMessage;
		}
	}
	return "Could not rename the wiki. Please try again.";
}
