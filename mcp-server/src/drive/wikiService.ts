/**
 * Fulcrum Wiki-Domänenlogik auf Basis von Google Drive.
 *
 * WAS: Übersetzt semantische Wiki-Operationen (`listSpaces`, `getWikiTree`,
 *      `searchPages`, `readPage`, `createPage`, `updatePage`, `movePage`,
 *      `archivePage`) in Fulcrums Google-Drive-Dateikonventionen.
 * WARUM: Fulcrum bildet Seiten-Hierarchien über Geschwister-Ordner ab, deren
 *        Name exakt der Drive-File-ID der Elternseite entspricht (siehe
 *        `src/lib/pages/movePagePlan.ts`). Außerdem nutzt Fulcrum `properties`
 *        (`pageName`, `isArchived`) und `pageWidth`-Frontmatter. Diese Logik
 *        kapseln wir hier, damit die KI nie rohe Drive-IDs oder Ordner manuell
 *        zusammenbauen muss.
 * WIE: Arbeitet gegen das `DriveClient`-Interface, berechnet Spaces, Bäume und
 *      Breadcrumbs im Speicher und schützt Schreiboperationen per Optimistic
 *      Locking (`expectedModifiedTime`) sowie Zyklusschutz beim Verschieben.
 */

import type { DriveClient, DriveFile } from "./client";

export const EXT = ".md";
export const FOLDER_MIME = "application/vnd.google-apps.folder";
export const FOLDER_NAME = "Fulcrum Documents";
export const MY_HOME_LABEL = "My Wiki";
export const OVERVIEW_NAME = `_myDrive_overview_please_do_not_touch${EXT}`;

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;
const PAGE_WIDTH_RE = /^pageWidth:\s*(readable|wide|full|reduced)\s*$/m;

export type PageWidth = "readable" | "wide" | "full";

export interface WikiSpace {
	rootPageId: string;
	rootFolderId: string;
	name: string;
	url: string;
}

export interface WikiTreeNode {
	pageId: string;
	title: string;
	modifiedTime?: string;
	url: string;
	children: WikiTreeNode[];
}

export interface SpaceTreeResult {
	space: WikiSpace;
	pages: WikiTreeNode[];
}

export interface SearchPageResult {
	pageId: string;
	title: string;
	spaceName: string | null;
	breadcrumbs: string[];
	archived: boolean;
	modifiedTime?: string;
	url: string;
}

export interface ReadPageResult {
	pageId: string;
	title: string;
	isSpaceRoot: boolean;
	spaceName: string | null;
	breadcrumbs: { pageId: string; title: string }[];
	childPages: { pageId: string; title: string }[];
	pageWidth: PageWidth;
	archived: boolean;
	modifiedTime?: string;
	url: string;
	markdown: string;
}

/**
 * Prüft konsistent zu `src/lib/helper/globalStateHelper.ts`, ob eine Datei
 * archiviert ist (`properties.isArchived === "true"` oder `true`).
 */
export function isArchived(file: DriveFile): boolean {
	const flag = file.properties?.isArchived;
	return flag === true || flag === "true";
}

/**
 * Prüft konsistent zu `src/lib/search/search-helper.ts`, ob eine Drive-Datei
 * eine durchsuchbare Wiki-Seite ist (`.md` oder Legacy `.mdf`, kein Ordner, nicht im Papierkorb).
 */
export function isWikiPageFile(file: DriveFile): boolean {
	if (file.trashed || file.mimeType === FOLDER_MIME) {
		return false;
	}
	return file.name.endsWith(EXT) || file.name.endsWith(".mdf");
}

/**
 * Extrahiert den anzeigbaren Seitentitel aus einem Drive-Dateinamen bzw. `pageName`.
 */
export function getPageTitle(file: DriveFile, isMyHomeOverview = false): string {
	if (file.properties?.pageName && typeof file.properties.pageName === "string") {
		return file.properties.pageName;
	}
	if (file.name === OVERVIEW_NAME) {
		return isMyHomeOverview ? MY_HOME_LABEL : "Overview";
	}
	if (file.name.endsWith(EXT)) {
		return file.name.slice(0, -EXT.length);
	}
	if (file.name.endsWith(".mdf")) {
		return file.name.slice(0, -4);
	}
	return file.name;
}

/**
 * Parst optionales `pageWidth`-Frontmatter (analog zu `src/lib/pageWidth.ts`),
 * damit die KI reines Markdown liest und beim Speichern die Seitenbreite erhält.
 */
export function parsePageFrontmatter(content: string): {
	pageWidth: PageWidth;
	body: string;
	hasFrontmatter: boolean;
} {
	const match = content.match(FRONTMATTER_RE);
	if (!match) {
		return { pageWidth: "readable", body: content, hasFrontmatter: false };
	}

	const widthMatch = match[1].match(PAGE_WIDTH_RE);
	const raw = widthMatch?.[1];
	const pageWidth: PageWidth =
		raw === "wide" || raw === "full" ? raw : "readable";
	return {
		pageWidth,
		body: content.slice(match[0].length),
		hasFrontmatter: true,
	};
}

/**
 * Serialisiert Markdown-Inhalt inklusive `pageWidth`-Frontmatter (nur bei `wide`/`full`).
 */
export function serializePageFrontmatter(
	body: string,
	pageWidth: PageWidth,
): string {
	if (pageWidth === "readable") {
		return body;
	}
	return `---\npageWidth: ${pageWidth}\n---\n${body}`;
}

/**
 * Escaped Backslashes und einfache Anführungszeichen für Google-Drive-Query-Strings.
 */
export function escapeDriveQueryTerm(term: string): string {
	return term.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

/**
 * Bereinigt einen vom LLM übergebenen Seitentitel zu einem sicheren `.md`-Dateinamen.
 */
function normalizePageFilename(rawTitle: string): string {
	const trimmed = rawTitle.trim().replace(/[/\\]/g, "-");
	const withoutExt = trimmed.endsWith(EXT)
		? trimmed.slice(0, -EXT.length).trim()
		: trimmed;
	if (!withoutExt) {
		throw new Error("Page title must not be empty.");
	}
	const filename = `${withoutExt}${EXT}`;
	if (filename === OVERVIEW_NAME) {
		throw new Error("Cannot use the reserved overview filename.");
	}
	return filename;
}

/**
 * Findet den Geschwister-Ordner für Unterseiten (`mimeType = folder` und `name === pageId`).
 */
function findChildFolder(pageId: string, files: DriveFile[]): DriveFile | null {
	return (
		files.find(
			(file) =>
				!file.trashed &&
				file.mimeType === FOLDER_MIME &&
				file.name === pageId,
		) ?? null
	);
}

/**
 * Kapselt alle Fulcrum-Wiki-Operationen für einen authentifizierten Nutzer.
 */
export class FulcrumWikiService {
	private readonly drive: DriveClient;
	private readonly appUrl: string;

	constructor(drive: DriveClient, appUrl: string) {
		this.drive = drive;
		this.appUrl = appUrl.replace(/\/+$/, "");
	}

	private pageUrl(pageId: string): string {
		return `${this.appUrl}/page/${pageId}`;
	}

	/**
	 * Ermittelt alle aktiven Wiki-Spaces (`My Wiki` + alle geteilten Spaces mit `pageName`),
	 * exakt analog zu `src/components/Sidebar/SidebarTree/wikiSpaces.ts`.
	 */
	private resolveSpacesFromFiles(files: DriveFile[]): WikiSpace[] {
		const spaces: WikiSpace[] = [];
		const seen = new Set<string>();

		// Persönlicher Root-Ordner "Fulcrum Documents"
		const myRootFolder = files.find(
			(file) =>
				!file.trashed &&
				file.mimeType === FOLDER_MIME &&
				file.name === FOLDER_NAME,
		);

		if (myRootFolder) {
			const overview = files.find(
				(file) =>
					!file.trashed &&
					file.name === OVERVIEW_NAME &&
					file.parents?.includes(myRootFolder.id),
			);
			if (overview) {
				spaces.push({
					rootPageId: overview.id,
					rootFolderId: myRootFolder.id,
					name: MY_HOME_LABEL,
					url: this.pageUrl(overview.id),
				});
				seen.add(overview.id);
			}
		}

		// Weitere / geteilte Spaces über `properties.pageName` auf der Overview-Datei
		const sharedSpaces = files
			.filter((file) => {
				if (seen.has(file.id) || file.trashed || isArchived(file)) {
					return false;
				}
				return Boolean(file.properties?.pageName && file.parents?.[0]);
			})
			.map((file) => ({
				rootPageId: file.id,
				rootFolderId: file.parents![0],
				name: String(file.properties!.pageName),
				url: this.pageUrl(file.id),
			}))
			.sort((a, b) => a.name.localeCompare(b.name, "en"));

		return [...spaces, ...sharedSpaces];
	}

	/**
	 * Baut die Breadcrumb-Kette (von Space-Root bis zur jeweiligen Seite) aus der
	 * geladenen Dateiliste auf.
	 */
	private resolveBreadcrumbs(
		page: DriveFile,
		files: DriveFile[],
		spaces: WikiSpace[],
	): {
		space: WikiSpace | null;
		breadcrumbs: { pageId: string; title: string }[];
	} {
		const fileById = new Map(files.map((f) => [f.id, f]));
		const spaceByRootFolder = new Map(spaces.map((s) => [s.rootFolderId, s]));
		const spaceByRootPage = new Map(spaces.map((s) => [s.rootPageId, s]));

		const directSpace = spaceByRootPage.get(page.id);
		if (directSpace) {
			return {
				space: directSpace,
				breadcrumbs: [{ pageId: directSpace.rootPageId, title: directSpace.name }],
			};
		}

		const chain: { pageId: string; title: string }[] = [
			{ pageId: page.id, title: getPageTitle(page) },
		];
		const visited = new Set<string>([page.id]);

		let currentFolderId = page.parents?.[0];
		let matchedSpace: WikiSpace | null = null;

		while (currentFolderId && !visited.has(currentFolderId)) {
			visited.add(currentFolderId);

			const space = spaceByRootFolder.get(currentFolderId);
			if (space) {
				matchedSpace = space;
				chain.unshift({ pageId: space.rootPageId, title: space.name });
				break;
			}

			const folder = fileById.get(currentFolderId);
			if (!folder) {
				break;
			}

			// Ist dieser Ordner ein Child-Folder einer Elternseite (folder.name === parentPage.id)?
			const parentPage = fileById.get(folder.name);
			if (parentPage && isWikiPageFile(parentPage)) {
				chain.unshift({
					pageId: parentPage.id,
					title: getPageTitle(parentPage),
				});
			}

			currentFolderId = folder.parents?.[0];
		}

		return { space: matchedSpace, breadcrumbs: chain };
	}

	/**
	 * Listet alle Wiki-Spaces des Nutzers auf.
	 */
	async listSpaces(): Promise<WikiSpace[]> {
		const files = await this.drive.listFiles("trashed=false");
		return this.resolveSpacesFromFiles(files);
	}

	/**
	 * Baut den vollständigen hierarchischen Seitenbaum für einen oder alle Spaces.
	 */
	async getWikiTree(options?: {
		spaceId?: string;
		maxDepth?: number;
	}): Promise<SpaceTreeResult[]> {
		const files = await this.drive.listFiles("trashed=false");
		const allSpaces = this.resolveSpacesFromFiles(files);

		const targetSpaces = options?.spaceId
			? allSpaces.filter(
					(s) =>
						s.rootPageId === options.spaceId ||
						s.rootFolderId === options.spaceId ||
						s.name.toLowerCase() === options.spaceId!.toLowerCase(),
				)
			: allSpaces;

		if (options?.spaceId && targetSpaces.length === 0) {
			throw new Error(
				`Space "${options.spaceId}" not found. Call list_spaces to see available spaces.`,
			);
		}

		const childrenByParent = new Map<string, DriveFile[]>();
		const folderByName = new Map<string, DriveFile>();

		for (const file of files) {
			if (file.trashed) continue;
			if (file.mimeType === FOLDER_MIME) {
				folderByName.set(file.name, file);
			}
			const parentId = file.parents?.[0];
			if (parentId) {
				const list = childrenByParent.get(parentId);
				if (list) list.push(file);
				else childrenByParent.set(parentId, [file]);
			}
		}

		const maxDepth = options?.maxDepth ?? 20;

		const buildChildren = (
			folderId: string,
			depth: number,
			ancestors: Set<string>,
		): WikiTreeNode[] => {
			if (depth > maxDepth) return [];
			const entries = childrenByParent.get(folderId) ?? [];

			const pages = entries
				.filter(
					(file) =>
						!file.trashed &&
						file.name !== OVERVIEW_NAME &&
						file.name.endsWith(EXT) &&
						!isArchived(file),
				)
				.sort((a, b) => a.name.localeCompare(b.name, "en"));

			return pages.map((page) => {
				const childFolder = folderByName.get(page.id);
				let children: WikiTreeNode[] = [];
				if (childFolder && !ancestors.has(childFolder.id)) {
					const nextAncestors = new Set(ancestors);
					nextAncestors.add(childFolder.id);
					children = buildChildren(childFolder.id, depth + 1, nextAncestors);
				}

				return {
					pageId: page.id,
					title: getPageTitle(page),
					modifiedTime: page.modifiedTime,
					url: this.pageUrl(page.id),
					children,
				};
			});
		};

		return targetSpaces.map((space) => ({
			space,
			pages: buildChildren(space.rootFolderId, 1, new Set([space.rootFolderId])),
		}));
	}

	/**
	 * Sucht per Google Drive Volltext- und Namenssuche nach Wiki-Seiten.
	 */
	async searchPages(options: {
		query: string;
		includeArchived?: boolean;
		limit?: number;
	}): Promise<SearchPageResult[]> {
		const trimmed = options.query.trim();
		if (!trimmed) {
			throw new Error("Search query must not be empty.");
		}

		const escaped = escapeDriveQueryTerm(trimmed);
		const driveQuery = `(fullText contains '${escaped}' or name contains '${escaped}') and trashed=false`;

		// Suchtreffer und Dateibaum parallel laden, damit wir saubere Breadcrumbs
		// und Space-Namen mitliefern können.
		const [matchedFiles, allFiles] = await Promise.all([
			this.drive.listFiles(driveQuery),
			this.drive.listFiles("trashed=false"),
		]);

		const spaces = this.resolveSpacesFromFiles(allFiles);
		const limit = Math.min(Math.max(options.limit ?? 20, 1), 100);

		const results: SearchPageResult[] = [];
		for (const file of matchedFiles) {
			if (!isWikiPageFile(file)) continue;
			const archived = isArchived(file);
			if (archived && !options.includeArchived) continue;

			const { space, breadcrumbs } = this.resolveBreadcrumbs(
				file,
				allFiles,
				spaces,
			);
			const isMyHome =
				space?.rootPageId === file.id && space.name === MY_HOME_LABEL;

			results.push({
				pageId: file.id,
				title: getPageTitle(file, isMyHome),
				spaceName: space?.name ?? null,
				breadcrumbs: breadcrumbs.map((b) => b.title),
				archived,
				modifiedTime: file.modifiedTime,
				url: this.pageUrl(file.id),
			});

			if (results.length >= limit) break;
		}

		return results;
	}

	/**
	 * Liest Inhalt, Metadaten, Breadcrumbs und direkte Unterseiten einer Seite.
	 */
	async readPage(pageId: string): Promise<ReadPageResult> {
		const [file, rawContent, allFiles] = await Promise.all([
			this.drive.getFileMetadata(pageId),
			this.drive.getFileContent(pageId),
			this.drive.listFiles("trashed=false"),
		]);

		if (file.trashed) {
			throw new Error(`Page "${pageId}" is in the Google Drive trash.`);
		}

		const spaces = this.resolveSpacesFromFiles(allFiles);
		const spaceRoot = spaces.find((s) => s.rootPageId === file.id);
		const { space, breadcrumbs } = this.resolveBreadcrumbs(
			file,
			allFiles,
			spaces,
		);

		// Direkte Unterseiten bestimmen (Space-Root → Space-Ordner, sonst Child-Folder mit name === pageId)
		const childContainerId = spaceRoot
			? spaceRoot.rootFolderId
			: findChildFolder(file.id, allFiles)?.id;

		const childPages = childContainerId
			? allFiles
					.filter(
						(candidate) =>
							!candidate.trashed &&
							candidate.name !== OVERVIEW_NAME &&
							candidate.name.endsWith(EXT) &&
							!isArchived(candidate) &&
							candidate.parents?.includes(childContainerId),
					)
					.sort((a, b) => a.name.localeCompare(b.name, "en"))
					.map((child) => ({
						pageId: child.id,
						title: getPageTitle(child),
					}))
			: [];

		const parsed = parsePageFrontmatter(rawContent);
		const isMyHome =
			spaceRoot !== undefined && spaceRoot.name === MY_HOME_LABEL;

		return {
			pageId: file.id,
			title: getPageTitle(file, isMyHome),
			isSpaceRoot: Boolean(spaceRoot),
			spaceName: space?.name ?? null,
			breadcrumbs,
			childPages,
			pageWidth: parsed.pageWidth,
			archived: isArchived(file),
			modifiedTime: file.modifiedTime,
			url: this.pageUrl(file.id),
			markdown: parsed.body,
		};
	}

	/**
	 * Erstellt eine neue Markdown-Seite unter einem Space-Root oder einer Elternseite.
	 * Legt bei Bedarf automatisch den Geschwister-Ordner `name === parentPageId` an.
	 */
	async createPage(options: {
		parentPageId: string;
		title: string;
		content: string;
	}): Promise<{
		pageId: string;
		title: string;
		modifiedTime?: string;
		url: string;
	}> {
		const filename = normalizePageFilename(options.title);
		const allFiles = await this.drive.listFiles("trashed=false");
		const spaces = this.resolveSpacesFromFiles(allFiles);

		const targetFolderId = await this.resolveOrCreateTargetFolder(
			options.parentPageId,
			allFiles,
			spaces,
		);

		const created = await this.drive.createMarkdownFile({
			name: filename,
			parentId: targetFolderId,
			content: options.content,
		});

		return {
			pageId: created.id,
			title: getPageTitle(created),
			modifiedTime: created.modifiedTime,
			url: this.pageUrl(created.id),
		};
	}

	/**
	 * Aktualisiert Inhalt und/oder Titel einer bestehenden Seite.
	 * Unterstützt Optimistic Locking via `expectedModifiedTime` und bewahrt das
	 * bestehende `pageWidth`-Frontmatter.
	 */
	async updatePage(options: {
		pageId: string;
		content?: string;
		title?: string;
		expectedModifiedTime?: string;
	}): Promise<{
		pageId: string;
		title: string;
		modifiedTime?: string;
		url: string;
	}> {
		if (options.content === undefined && options.title === undefined) {
			throw new Error("Provide at least `content` or `title` to update.");
		}

		const current = await this.drive.getFileMetadata(options.pageId);
		if (current.trashed) {
			throw new Error(`Page "${options.pageId}" is trashed and cannot be updated.`);
		}
		if (!isWikiPageFile(current)) {
			throw new Error(`File "${options.pageId}" is not a Fulcrum Markdown page.`);
		}

		// Optimistic Locking gegen parallele Änderungen im Browser-Tab
		if (
			options.expectedModifiedTime &&
			current.modifiedTime &&
			current.modifiedTime !== options.expectedModifiedTime
		) {
			throw new Error(
				`Conflict: Page "${options.pageId}" was modified at ${current.modifiedTime} (expected ${options.expectedModifiedTime}). Call read_page first to inspect the latest version before retrying.`,
			);
		}

		let updated = current;

		if (options.content !== undefined) {
			const incomingParsed = parsePageFrontmatter(options.content);
			let finalContent = options.content;

			// Bestehende Seitenbreite (wide/full) bewahren, wenn das LLM kein eigenes Frontmatter sendet
			if (!incomingParsed.hasFrontmatter) {
				const existingContent = await this.drive.getFileContent(options.pageId);
				const existingParsed = parsePageFrontmatter(existingContent);
				finalContent = serializePageFrontmatter(
					options.content,
					existingParsed.pageWidth,
				);
			}

			updated = await this.drive.updateFileContent(options.pageId, finalContent);
		}

		if (options.title !== undefined) {
			if (current.name === OVERVIEW_NAME) {
				throw new Error(
					"Space overview pages cannot be renamed via update_page.",
				);
			}
			const nextFilename = normalizePageFilename(options.title);
			if (nextFilename !== updated.name) {
				updated = await this.drive.updateFileMetadata(options.pageId, {
					name: nextFilename,
				});
			}
		}

		return {
			pageId: updated.id,
			title: getPageTitle(updated),
			modifiedTime: updated.modifiedTime,
			url: this.pageUrl(updated.id),
		};
	}

	/**
	 * Verschiebt eine Seite inklusive ihres gesamten Unterseiten-Ordners (`name === pageId`)
	 * unter eine andere Elternseite oder einen Space-Root (mit Zyklusschutz).
	 */
	async movePage(options: {
		pageId: string;
		targetParentPageId: string;
	}): Promise<{
		pageId: string;
		movedChildFolder: boolean;
		destinationFolderId: string;
		url: string;
	}> {
		const allFiles = await this.drive.listFiles("trashed=false");
		const spaces = this.resolveSpacesFromFiles(allFiles);
		const fileById = new Map(allFiles.map((f) => [f.id, f]));

		const page = fileById.get(options.pageId);
		if (!page || !isWikiPageFile(page)) {
			throw new Error(`Page "${options.pageId}" not found.`);
		}

		const isRoot = spaces.some((s) => s.rootPageId === page.id);
		if (isRoot || page.name === OVERVIEW_NAME) {
			throw new Error("Space root pages cannot be moved.");
		}

		if (options.pageId === options.targetParentPageId) {
			throw new Error("Cannot move a page into itself.");
		}

		// Zyklusschutz: Prüfen, ob `targetParentPageId` im eigenen Subtree liegt
		const ownChildFolder = findChildFolder(page.id, allFiles);
		if (ownChildFolder) {
			const subtreeFolderIds = this.collectSubtreeFolderIds(
				ownChildFolder.id,
				allFiles,
			);
			const targetFile = fileById.get(options.targetParentPageId);
			const targetParentFolder = targetFile?.parents?.[0];
			if (
				subtreeFolderIds.has(options.targetParentPageId) ||
				(targetParentFolder && subtreeFolderIds.has(targetParentFolder))
			) {
				throw new Error(
					"Cannot move a page into one of its own descendant pages.",
				);
			}
		}

		const destinationFolderId = await this.resolveOrCreateTargetFolder(
			options.targetParentPageId,
			allFiles,
			spaces,
		);

		const currentParentId = page.parents?.[0];
		if (!currentParentId) {
			throw new Error(`Page "${page.id}" has no parent folder in Google Drive.`);
		}

		if (currentParentId !== destinationFolderId) {
			await this.drive.moveFile(page.id, currentParentId, destinationFolderId);
		}

		let movedChildFolder = false;
		if (ownChildFolder) {
			const folderParentId = ownChildFolder.parents?.[0];
			if (folderParentId && folderParentId !== destinationFolderId) {
				await this.drive.moveFile(
					ownChildFolder.id,
					folderParentId,
					destinationFolderId,
				);
				movedChildFolder = true;
			}
		}

		return {
			pageId: page.id,
			movedChildFolder,
			destinationFolderId,
			url: this.pageUrl(page.id),
		};
	}

	/**
	 * Archiviert eine Seite (oder stellt sie wieder her) über `properties.isArchived`.
	 * Bewusst kein hartes Löschen durch KI.
	 */
	async archivePage(options: {
		pageId: string;
		archived?: boolean;
	}): Promise<{
		pageId: string;
		title: string;
		archived: boolean;
		url: string;
	}> {
		const archived = options.archived ?? true;
		const current = await this.drive.getFileMetadata(options.pageId);
		if (current.trashed) {
			throw new Error(`Page "${options.pageId}" is in the Google Drive trash.`);
		}
		if (current.name === OVERVIEW_NAME) {
			throw new Error("Space overview pages cannot be archived.");
		}

		const updated = await this.drive.updateFileMetadata(options.pageId, {
			properties: { isArchived: archived ? "true" : "false" },
		});

		return {
			pageId: updated.id,
			title: getPageTitle(updated),
			archived,
			url: this.pageUrl(updated.id),
		};
	}

	/**
	 * Bestimmt den Ziel-Drive-Ordner für eine `parentPageId` (Space-Root oder
	 * normale Seite) und legt den Child-Folder `name === parentPageId` bei Bedarf an.
	 */
	private async resolveOrCreateTargetFolder(
		parentPageId: string,
		allFiles: DriveFile[],
		spaces: WikiSpace[],
	): Promise<string> {
		// 1. Ist es ein Space-Root (per rootPageId oder rootFolderId)?
		const space = spaces.find(
			(s) => s.rootPageId === parentPageId || s.rootFolderId === parentPageId,
		);
		if (space) {
			return space.rootFolderId;
		}

		// 2. Normale Elternseite suchen
		const parentPage = allFiles.find(
			(f) => f.id === parentPageId && isWikiPageFile(f),
		);
		if (!parentPage) {
			throw new Error(
				`Parent page or space "${parentPageId}" not found. Call list_spaces or get_wiki_tree first.`,
			);
		}

		// 3. Existiert bereits ein Geschwister-Ordner mit name === parentPageId?
		const existingChildFolder = findChildFolder(parentPage.id, allFiles);
		if (existingChildFolder) {
			return existingChildFolder.id;
		}

		// 4. Andernfalls im selben Elternordner der Elternseite neu anlegen
		const parentPageFolderId = parentPage.parents?.[0];
		if (!parentPageFolderId) {
			throw new Error(
				`Parent page "${parentPage.id}" has no parent folder in Google Drive.`,
			);
		}

		const createdFolder = await this.drive.createFolder({
			name: parentPage.id,
			parentId: parentPageFolderId,
		});
		return createdFolder.id;
	}

	/**
	 * Sammelt rekursiv alle Ordner-IDs innerhalb eines Teilbaums zur Zykluserkennung.
	 */
	private collectSubtreeFolderIds(
		rootFolderId: string,
		allFiles: DriveFile[],
	): Set<string> {
		const result = new Set<string>([rootFolderId]);
		const queue = [rootFolderId];

		while (queue.length > 0) {
			const folderId = queue.shift()!;
			for (const file of allFiles) {
				if (
					!file.trashed &&
					file.mimeType === FOLDER_MIME &&
					file.parents?.includes(folderId) &&
					!result.has(file.id)
				) {
					result.add(file.id);
					queue.push(file.id);
				}
			}
		}

		return result;
	}
}
