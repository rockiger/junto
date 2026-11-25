/**
 * Google Drive API v3 Client (reiner `fetch`-Client ohne SDK-Overhead).
 *
 * WAS: Kapselt alle Lese- und Schreiboperationen gegen Google Drive v3
 *      (Dateiliste mit Pagination, Metadaten, Markdown-Inhalt, Multipart-Upload,
 *      Ordner-Erstellung und Verschieben).
 * WARUM: Der MCP-Server soll schlank in Bun laufen und sich exakt so verhalten
 *        wie Fulcrums Frontend-Client (`src/lib/gdrive/gdrive.jsx`), inklusive
 *        Shared Drives (`allDrives`) und Volltext-Indexierung.
 * WIE: Nutzt Web-Standard `fetch` mit Bearer-Auth. Falls das Google Access Token
 *      abgelaufen ist (oder Drive mit `401` antwortet), wird es einmalig über
 *      das im MCP-Token eingebettete `refresh_token` erneuert.
 */

import type { ServerConfig } from "../config";
import { exchangeGoogleToken, type FetchFn } from "../oauth/routes";

const DRIVE_API_BASE = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD_BASE = "https://www.googleapis.com/upload/drive/v3/files";

export const DRIVE_FILE_FIELDS =
	"capabilities,description,iconLink,id,name,mimeType,modifiedByMeTime,modifiedTime,shared,ownedByMe,parents,properties,trashed,viewedByMeTime,starred";

export interface DriveFile {
	id: string;
	name: string;
	mimeType: string;
	parents?: string[];
	properties?: Record<string, string | boolean | undefined>;
	modifiedTime?: string;
	modifiedByMeTime?: string;
	trashed?: boolean;
	starred?: boolean;
	shared?: boolean;
	ownedByMe?: boolean;
	description?: string;
}

export interface CreateMarkdownFileInput {
	name: string;
	parentId: string;
	content: string;
	properties?: Record<string, string>;
}

export interface UpdateMetadataInput {
	name?: string;
	properties?: Record<string, string | null>;
}

/**
 * Abstrakte Schnittstelle für Google-Drive-Operationen.
 * Ermöglicht schnelle Unit-Tests der Wiki-Logik ohne echte Netzwerkaufrufe.
 */
export interface DriveClient {
	listFiles(query?: string): Promise<DriveFile[]>;
	getFileMetadata(fileId: string): Promise<DriveFile>;
	getFileContent(fileId: string): Promise<string>;
	createMarkdownFile(input: CreateMarkdownFileInput): Promise<DriveFile>;
	updateFileContent(fileId: string, content: string): Promise<DriveFile>;
	updateFileMetadata(
		fileId: string,
		metadata: UpdateMetadataInput,
	): Promise<DriveFile>;
	createFolder(input: { name: string; parentId: string }): Promise<DriveFile>;
	moveFile(
		fileId: string,
		removeParentId: string,
		addParentId: string,
	): Promise<DriveFile>;
}

export interface GoogleTokenState {
	accessToken: string;
	refreshToken?: string;
	expiresAt: number;
}

/**
 * Produktive `DriveClient`-Implementierung auf Basis von Google Drive REST v3.
 */
export class GoogleDriveClient implements DriveClient {
	private accessToken: string;
	private readonly refreshToken?: string;
	private expiresAt: number;
	private readonly config: ServerConfig;
	private readonly fetchImpl: FetchFn;

	constructor(
		tokens: GoogleTokenState,
		config: ServerConfig,
		fetchImpl: FetchFn = fetch,
	) {
		this.accessToken = tokens.accessToken;
		this.refreshToken = tokens.refreshToken;
		this.expiresAt = tokens.expiresAt;
		this.config = config;
		this.fetchImpl = fetchImpl;
	}

	/**
	 * Stellt sicher, dass ein gültiges Google Access Token vorliegt.
	 * Erneuert es proaktiv 60 Sekunden vor Ablauf via Refresh Token.
	 */
	private async ensureValidToken(forceRefresh = false): Promise<string> {
		const now = Math.floor(Date.now() / 1000);
		const isExpiring = this.expiresAt - 60 <= now;

		if ((forceRefresh || isExpiring) && this.refreshToken) {
			const refreshed = await exchangeGoogleToken(
				this.config,
				{
					grant_type: "refresh_token",
					refresh_token: this.refreshToken,
				},
				this.fetchImpl,
			);
			this.accessToken = refreshed.access_token;
			this.expiresAt = now + refreshed.expires_in;
		}

		return this.accessToken;
	}

	/**
	 * Führt einen authentifizierten Drive-Request aus und wiederholt ihn bei `401`
	 * genau einmal mit frisch erneuertem Google-Token.
	 */
	private async driveFetch(
		url: string,
		init: RequestInit = {},
		retried = false,
	): Promise<Response> {
		const token = await this.ensureValidToken(false);
		const headers = new Headers(init.headers);
		headers.set("Authorization", `Bearer ${token}`);

		const response = await this.fetchImpl(url, { ...init, headers });

		if (response.status === 401 && !retried && this.refreshToken) {
			await this.ensureValidToken(true);
			return this.driveFetch(url, init, true);
		}

		if (!response.ok) {
			const errorText = await response.text();
			throw new Error(
				`Google Drive API error (${response.status}): ${errorText.slice(0, 400)}`,
			);
		}

		return response;
	}

	/**
	 * Lädt alle passenden Dateien seitenweise (inkl. Shared Drives).
	 */
	async listFiles(query = "trashed=false"): Promise<DriveFile[]> {
		const files: DriveFile[] = [];
		let pageToken: string | undefined = undefined;

		do {
			const url = new URL(DRIVE_API_BASE);
			url.searchParams.set("corpora", "allDrives");
			url.searchParams.set("includeItemsFromAllDrives", "true");
			url.searchParams.set("supportsAllDrives", "true");
			url.searchParams.set("pageSize", "1000");
			url.searchParams.set(
				"fields",
				`files(${DRIVE_FILE_FIELDS}),nextPageToken`,
			);
			url.searchParams.set("q", query);
			if (pageToken) {
				url.searchParams.set("pageToken", pageToken);
			}

			const response = await this.driveFetch(url.toString());
			const data = (await response.json()) as {
				files?: DriveFile[];
				nextPageToken?: string;
			};

			if (data.files) {
				files.push(...data.files);
			}
			pageToken = data.nextPageToken;
		} while (pageToken);

		return files;
	}

	async getFileMetadata(fileId: string): Promise<DriveFile> {
		const url = new URL(`${DRIVE_API_BASE}/${encodeURIComponent(fileId)}`);
		url.searchParams.set("supportsAllDrives", "true");
		url.searchParams.set("fields", DRIVE_FILE_FIELDS);

		const response = await this.driveFetch(url.toString());
		return (await response.json()) as DriveFile;
	}

	async getFileContent(fileId: string): Promise<string> {
		const url = new URL(`${DRIVE_API_BASE}/${encodeURIComponent(fileId)}`);
		url.searchParams.set("alt", "media");
		url.searchParams.set("supportsAllDrives", "true");

		const response = await this.driveFetch(url.toString());
		return response.text();
	}

	/**
	 * Erstellt eine neue `.md`-Datei inklusive Inhalt atomar per Multipart-Upload.
	 */
	async createMarkdownFile({
		name,
		parentId,
		content,
		properties,
	}: CreateMarkdownFileInput): Promise<DriveFile> {
		const boundary = `fulcrum_${crypto.randomUUID().replace(/-/g, "")}`;
		const metadata: Record<string, unknown> = {
			name,
			mimeType: "text/markdown",
			parents: [parentId],
		};
		if (properties) {
			metadata.properties = properties;
		}

		const multipartBody = [
			`--${boundary}`,
			"Content-Type: application/json; charset=UTF-8",
			"",
			JSON.stringify(metadata),
			`--${boundary}`,
			"Content-Type: text/markdown; charset=UTF-8",
			"",
			content,
			`--${boundary}--`,
		].join("\r\n");

		const url = new URL(DRIVE_UPLOAD_BASE);
		url.searchParams.set("uploadType", "multipart");
		url.searchParams.set("supportsAllDrives", "true");
		url.searchParams.set("useContentAsIndexableText", "true");
		url.searchParams.set("fields", DRIVE_FILE_FIELDS);

		const response = await this.driveFetch(url.toString(), {
			method: "POST",
			headers: {
				"Content-Type": `multipart/related; boundary=${boundary}`,
			},
			body: multipartBody,
		});

		return (await response.json()) as DriveFile;
	}

	/**
	 * Aktualisiert den Markdown-Inhalt einer bestehenden Datei (inkl. Volltext-Index).
	 */
	async updateFileContent(
		fileId: string,
		content: string,
	): Promise<DriveFile> {
		const url = new URL(`${DRIVE_UPLOAD_BASE}/${encodeURIComponent(fileId)}`);
		url.searchParams.set("uploadType", "media");
		url.searchParams.set("supportsAllDrives", "true");
		url.searchParams.set("useContentAsIndexableText", "true");
		url.searchParams.set("fields", DRIVE_FILE_FIELDS);

		const response = await this.driveFetch(url.toString(), {
			method: "PATCH",
			headers: {
				"Content-Type": "text/markdown; charset=UTF-8",
			},
			body: content,
		});

		return (await response.json()) as DriveFile;
	}

	async updateFileMetadata(
		fileId: string,
		metadata: UpdateMetadataInput,
	): Promise<DriveFile> {
		const url = new URL(`${DRIVE_API_BASE}/${encodeURIComponent(fileId)}`);
		url.searchParams.set("supportsAllDrives", "true");
		url.searchParams.set("fields", DRIVE_FILE_FIELDS);

		const response = await this.driveFetch(url.toString(), {
			method: "PATCH",
			headers: {
				"Content-Type": "application/json; charset=UTF-8",
			},
			body: JSON.stringify(metadata),
		});

		return (await response.json()) as DriveFile;
	}

	async createFolder({
		name,
		parentId,
	}: {
		name: string;
		parentId: string;
	}): Promise<DriveFile> {
		const url = new URL(DRIVE_API_BASE);
		url.searchParams.set("supportsAllDrives", "true");
		url.searchParams.set("fields", DRIVE_FILE_FIELDS);

		const response = await this.driveFetch(url.toString(), {
			method: "POST",
			headers: {
				"Content-Type": "application/json; charset=UTF-8",
			},
			body: JSON.stringify({
				name,
				mimeType: "application/vnd.google-apps.folder",
				parents: [parentId],
			}),
		});

		return (await response.json()) as DriveFile;
	}

	async moveFile(
		fileId: string,
		removeParentId: string,
		addParentId: string,
	): Promise<DriveFile> {
		const url = new URL(`${DRIVE_API_BASE}/${encodeURIComponent(fileId)}`);
		url.searchParams.set("removeParents", removeParentId);
		url.searchParams.set("addParents", addParentId);
		url.searchParams.set("enforceSingleParent", "true");
		url.searchParams.set("supportsAllDrives", "true");
		url.searchParams.set("fields", DRIVE_FILE_FIELDS);

		const response = await this.driveFetch(url.toString(), {
			method: "PATCH",
			headers: {
				"Content-Type": "application/json; charset=UTF-8",
			},
			body: "{}",
		});

		return (await response.json()) as DriveFile;
	}
}
