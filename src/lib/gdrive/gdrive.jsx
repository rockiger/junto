import { ensureGapi, getGapi } from "./ensureGapi";
import { getUserEmail } from "../googleAuth/userInfo";
import {
	forceRefreshAuth,
	getAccessToken,
	isTokenValid,
} from "../googleAuth/tokenStore";
import { withAuthRetry } from "../googleAuth/withAuthRetry";

const driveUploadPath = "https://www.googleapis.com/upload/drive/v3/files";

// 'id' is driveId - unique file id on google drive
// 'version' is driveVersion - version of file on google drive
// 'name' name of the file on google drive
// 'appProperties' keep the custom `ifid` field

const fileFields =
	"capabilities,createdTime,description,iconLink,id,name,mimeType,modifiedByMeTime,modifiedTime,shared,ownedByMe,parents,properties,trashed,viewedByMeTime,starred";
/* const fileFields = '*' */

function formatFileDescription(response) {
	response = response || null;
	if (response && !response.error) {
		return response;
	} else {
		return {
			driveId: "",
			driveVersion: -1,
			name: "",
			ifid: "",
		};
	}
}

let clientLoaded = false;

/**
 * Loads the client. When ready isLoaded() will return true.
 * Never rejects
 *
 * @method init
 * @return {boolean}
 */
export function isLoaded() {
	return clientLoaded;
}

/**
 * Loads the client. When ready isLoaded() will return true.
 * Never rejects
 *
 * @method init
 * @return {Promise}
 */
export function init() {
	return ensureGapi()
		.then(
			() =>
				new Promise((resolve) => {
					getGapi().load("client", () =>
						getGapi().client.load("drive", "v3", () => {
							clientLoaded = true;
							resolve();
						}),
					);
				}),
		)
		.catch((err) => {
			console.error("Failed to load gapi", err);
		});
}

/**
 * Lists files stored in the user's hidden Google Drive `appDataFolder`.
 *
 * Uses `withAuthRetry` so an expired access token is refreshed automatically,
 * and falls back to an empty array if Google Drive omits the `files` field.
 *
 * @method listAppDataFiles
 * @return {Promise<Array<{ id: string, name?: string }>>} Matching appData file entries.
 */
export function listAppDataFiles() {
	return withAuthRetry(async () => {
		const response = await getGapi().client.drive.files.list({
			spaces: "appDataFolder",
			fields: "nextPageToken, files(id, name)",
			pageSize: 100,
		});
		return response?.result?.files ?? [];
	});
}

/**
 * Creates a JSON file in Google Drive's hidden `appDataFolder` and writes its initial payload.
 *
 * Separate from `createFile` because `appDataFolder` files must not use `supportsAllDrives`,
 * must use `application/json`, and must never be added to the user's wiki file tree.
 *
 * @method createAppDataFile
 * @param {string} name File name inside `appDataFolder` (e.g. `"hints.json"`).
 * @param {unknown} [initialData={}] JSON-serializable initial content written after creation.
 * @return {Promise<string>} The Google Drive file ID of the created appData file.
 */
export async function createAppDataFile(name, initialData = {}) {
	const fileId = await withAuthRetry(async () => {
		const response = await getGapi().client.drive.files.create({
			fields: "id, name",
			resource: {
				name,
				mimeType: "application/json",
				parents: ["appDataFolder"],
			},
		});
		return response.result.id;
	});

	if (!fileId) {
		throw new Error(`Failed to create appData file "${name}"`);
	}

	await updateAppDataFile(fileId, initialData);
	return fileId;
}

/**
 * Replaces the JSON content of a file stored in Google Drive's `appDataFolder`.
 *
 * Serializes `data` explicitly as JSON with `Content-Type: application/json` so
 * `gapi.client.request` always uploads valid JSON instead of stringifying objects
 * ambiguously or enabling wiki full-text indexing.
 *
 * @method updateAppDataFile
 * @param {string} driveId Google Drive file identifier inside `appDataFolder`.
 * @param {unknown} data JSON-serializable payload to persist.
 * @return {Promise<object>} Updated Drive file metadata (`id`, `name`).
 */
export function updateAppDataFile(driveId, data) {
	return withAuthRetry(
		() =>
			new Promise((resolve, reject) => {
				getGapi()
					.client.request({
						path: `${driveUploadPath}/${driveId}`,
						method: "PATCH",
						params: {
							uploadType: "media",
							fields: "id, name",
						},
						headers: {
							"Content-Type": "application/json",
						},
						body: JSON.stringify(data),
					})
					.then(
						(response) => resolve(formatFileDescription(response.result)),
						reject,
					);
			}),
	);
}

/**
 * Get all stories available on the Google Drive. Never rejects
 *
 * @method listFiles
 * @return {Promise|Array} A promise of the result that
 * returns an array of file descriptions:
 * [{driveId, driveVersion, name, ifid}]
 */
export function listFiles(searchTerm = "", orderBy = "") {
	let order = "";
	let q = `fullText contains '${searchTerm}' or name contains '${searchTerm}' and trashed=false`;
	if (!searchTerm && orderBy) {
		q = "trashed=false";
		order = orderBy;
	}
	return new Promise((resolve, _reject) => {
		getGapi()
			.client.drive.files.list({
				corpora: "allDrives",
				pageSize: 100,
				fields: `files(${fileFields}), nextPageToken`,
				includeItemsFromAllDrives: true,
				orderBy: order,
				q,
				supportsAllDrives: true,
			})
			.execute((response) => resolve(formatResult(response)));
	});
}

/**
 * Get all stories available on the Google Drive. Never rejects
 *
 * @method listFiles
 * @return {Promise|Array} A promise of the result that
 * returns an array of file descriptions:
 * [{driveId, driveVersion, name, ifid}]
 */
export async function listFilesChunked(searchTerm = "", orderBy = "") {
	return withAuthRetry(() => listFilesChunkedRequest(searchTerm, orderBy));
}

/**
 * Paginates through matching Google Drive files using maximum Drive page size.
 *
 * What: Queries `drive.files.list` with `pageSize: 1000` until `nextPageToken`
 * is exhausted.
 * Why: Avoids Drive's default 100-item page size (up to 10x more sequential
 * roundtrips) and skips the slow `fullText contains ''` index scan on full-tree
 * listings.
 * How: Uses plain `"trashed=false"` when `searchTerm` is empty, groups
 * `(fullText or name) and trashed=false` for searches, and appends each page.
 */
async function listFilesChunkedRequest(searchTerm = "", orderBy = "") {
	let files = [];
	const order = !searchTerm && orderBy ? orderBy : "";
	let pageToken;
	const q = searchTerm
		? `(fullText contains '${searchTerm}' or name contains '${searchTerm}') and trashed=false`
		: "trashed=false";

	do {
		const response = await getGapi().client.drive.files.list({
			corpora: "allDrives",
			pageSize: 1000,
			pageToken,
			fields: `files(${fileFields}), nextPageToken`,
			includeItemsFromAllDrives: true,
			orderBy: order,
			q,
			supportsAllDrives: true,
		});
		pageToken = response.result.nextPageToken;
		files = files.concat(response.result.files || []);
	} while (pageToken);

	return files;
}

const imageListFields = "id,name,mimeType,thumbnailLink,hasThumbnail";

/**
 * Lists all image files accessible to the app on Google Drive.
 *
 * @return {Promise<Array<{ id: string, name: string, mimeType: string, thumbnailLink?: string, iconLink?: string }>>}
 */
export async function listImageFiles() {
	await refreshSession();
	let files = [];
	let pageToken;
	const q = "trashed=false and mimeType contains 'image/'";

	do {
		const response = await getGapi().client.drive.files.list({
			corpora: "allDrives",
			pageSize: 100,
			pageToken,
			fields: `files(${imageListFields}), nextPageToken`,
			includeItemsFromAllDrives: true,
			orderBy: "modifiedTime desc",
			q,
			supportsAllDrives: true,
		});
		files = files.concat(response.result.files || []);
		pageToken = response.result.nextPageToken;
	} while (pageToken);

	return files;
}

/**
 * Get all revisions of a file.
 *
 * @method listRevisions
 * @return {Promise|Array} A promise of the result that
 * returns an array of revision descriptions.
 */
export function listRevisions(fileId) {
	return getGapi().client.drive.revisions.list({
		fileId,
		fields: "*",
	});
}

/**
 * Creates domain-wide `fileOrganizer` permission on newly created Shared Drive
 * items when `teamDriveId` is present.
 *
 * @param {{ id?: string, teamDriveId?: string } | undefined} file
 * @param {boolean} supportsAllDrives
 */
async function ensureSharedDriveDomainPermission(file, supportsAllDrives) {
	if (!file?.teamDriveId || !supportsAllDrives) {
		return;
	}
	const domain = getDomainOfCurrentUser();
	await getGapi().client.drive.permissions.create({
		fields: "*",
		fileId: file.id,
		resource: {
			allowFileDiscovery: true,
			domain,
			role: "fileOrganizer",
			type: "domain",
		},
		supportsAllDrives,
	});
}

/**
 * Creates a Markdown wiki page on Google Drive in a single HTTP request and
 * returns the full Drive file metadata (`fileFields`).
 *
 * What: Creates either an empty `.md` file via `drive.files.create` or a
 * populated `.md` file via `POST /upload/drive/v3/files?uploadType=multipart`.
 * Why: Eliminates the redundant second `PATCH` roundtrip when creating empty
 * subpages or pre-filled overview pages, cutting creation latency in half.
 * How: Branches on `content.length > 0`, runs under `withAuthRetry`, applies
 * Shared Drive domain permissions when needed, and returns the created file
 * description directly.
 *
 * @method createMarkdownFile
 * @param {{ name: string, parentId: string, content?: string, supportsAllDrives?: boolean, pageName?: string }} params
 * @return {Promise<object | undefined>} Created Drive file metadata.
 */
export async function createMarkdownFile({
	name,
	parentId,
	content = "",
	supportsAllDrives = true,
	pageName = "",
}) {
	const fileMetadata = {
		name,
		mimeType: "text/markdown",
	};
	if (parentId) fileMetadata.parents = [parentId];
	if (pageName) fileMetadata.properties = { pageName };

	try {
		const response = await withAuthRetry(() => {
			if (content) {
				const boundary = "-batch-31415926579323846boundatydnfj111";
				const delimiter = `\r\n--${boundary}\r\n`;
				const closeDelim = `\r\n--${boundary}--`;
				const multipartRequestBody =
					delimiter +
					"Content-Type: application/json; charset=UTF-8\r\n\r\n" +
					JSON.stringify(fileMetadata) +
					delimiter +
					"Content-Type: text/markdown; charset=UTF-8\r\n\r\n" +
					content +
					closeDelim;

				return getGapi().client.request({
					path: driveUploadPath,
					method: "POST",
					params: {
						uploadType: "multipart",
						fields: fileFields,
						useContentAsIndexableText: true,
						supportsAllDrives,
					},
					headers: {
						"Content-Type": `multipart/related; boundary="${boundary}"`,
					},
					body: multipartRequestBody,
				});
			}

			return getGapi().client.drive.files.create({
				fields: fileFields,
				resource: fileMetadata,
				supportsAllDrives,
			});
		});

		let rawFile = response?.result;
		if (!rawFile && typeof response?.body === "string" && response.body) {
			rawFile = JSON.parse(response.body);
		}
		const file = formatFileDescription(rawFile);
		await ensureSharedDriveDomainPermission(file, supportsAllDrives);
		return file;
	} catch (err) {
		alert(`Couldn't create new file. Please reload the page and try again.`);
		console.log(err);
		return undefined;
	}
}

/**
 * Creates file with name and a parentId.
 *
 * @method createFile
 * @param {{ name: string, parentId: string, supportsAllDrives?: boolean, pageName?: string }} params
 * @return {Promise<string | undefined>} An id of the created file
 */
export async function createFile({
	name,
	parentId,
	supportsAllDrives = true,
	pageName = "",
}) {
	const file = await createMarkdownFile({
		name,
		parentId,
		content: "",
		supportsAllDrives,
		pageName,
	});
	return file?.id;
}

/**
 * @typedef CreateNewWikiParams
 * @property {string} [name]
 * @property {string|null} [parentId]
 * @property {boolean} [supportsAllDrives]
 * @property {string} [description]
 * @property {boolean} [isWikiRoot]
 */
/**
 * Creates a new (wiki) folder in the base directory
 *
 * @method createNewWiki
 * @param {CreateNewWikiParams} [opts]
 * @return {object} An id of the created file
 * a file description: {driveId, driveVersion, name, ifid}
 */
export async function createNewWiki({
	description = "",
	isWikiRoot = true,
	name = "Fulcrum Documents",
	parentId = null,
	supportsAllDrives = true,
} = {}) {
	const fileMetadata = {
		name: name,
		mimeType: "application/vnd.google-apps.folder",
	};
	if (parentId) fileMetadata.parents = [parentId];
	if (description) fileMetadata.description = description;
	if (isWikiRoot) fileMetadata.properties = { wikiRoot: true };

	try {
		const result = await getGapi().client.drive.files.create({
			fields: fileFields,
			resource: fileMetadata,
			supportsAllDrives,
		});

		const folder = JSON.parse(result.body);
		console.log(folder);
		if (folder.teamDriveId && supportsAllDrives) {
			// create permission
			const domain = getDomainOfCurrentUser();
			// eslint-disable-next-line
			const _permissionResult = await getGapi().client.drive.permissions.create(
				{
					fields: "*",
					fileId: folder.id,
					resource: {
						allowFileDiscovery: true,
						domain,
						role: "fileOrganizer",
						type: "domain",
					},
					supportsAllDrives,
				},
			);
		}
		return folder;
	} catch (err) {
		alert(`We couldn't create your base on your Google Drive.`);
		console.error(err.body);
	}
}

/**
 * Creates file with name and uploads data. Never rejects
 *
 * @method createFileWithContent
 * @param {String} name Name of the new file on Google Drive
 * @param {String} ifid Interactive Fiction Identifier. Internal id
 * @param {String} data Data to put into the file
 * @return {Promise|Object} A promise of the result that returns
 * a file description: {driveId, driveVersion, name, ifid}
 */
export function createFileWithContent(name, ifid, data) {
	// TODO get rid of ifid
	// Current version of gapi.client.drive is not capable of
	// uploading the file so we'll do it with more generic
	// interface. This will create file with given name and
	// properties in one request with multipart request.

	// Some random string that is unlikely to be in transmitted data:
	const boundary = "-batch-31415926579323846boundatydnfj111";
	const delimiter = `\r\n--${boundary}\r\n`;
	const close_delim = `\r\n--${boundary}--`;

	const metadata = {
		mimeType: "Content-Type: text/json",
		name: name,
		appProperties: { ifid: ifid },
	};

	const multipartRequestBody =
		delimiter +
		"Content-Type: application/json\r\n\r\n" +
		JSON.stringify(metadata) +
		delimiter +
		"Content-Type: text/xml\r\n\r\n" +
		data +
		close_delim;

	return new Promise((resolve, _reject) => {
		getGapi()
			.client.request({
				path: driveUploadPath,
				method: "POST",
				params: {
					uploadType: "multipart",
					fields: fileFields,
				},
				headers: {
					"Content-Type": `multipart/related; boundary="${boundary}"`,
				},
				body: multipartRequestBody,
			})
			.then(
				(response) => resolve(formatFileDescription(response.result)),
				(_error) => resolve(formatFileDescription()),
			);
	});
}

/**
 * @param {string} fileId Google Drive file id
 * @returns {string} Image src URL for markdown / img tags
 */
export function driveImageSrc(fileId) {
	return `https://drive.google.com/uc?id=${fileId}&export=download`;
}

/**
 * @param {string} src Image src from markdown or editor
 * @returns {string|null} Google Drive file id if src is a Drive image URL
 */
export function parseDriveImageFileId(src) {
	if (!src || typeof src !== "string") return null;
	const normalized = src.replace(/&amp;/g, "&");
	const uc = normalized.match(/drive\.google\.com\/uc\?[^#]*\bid=([^&#]+)/);
	if (uc) return uc[1];
	const file = normalized.match(/drive\.google\.com\/file\/d\/([^/?#]+)/);
	if (file) return file[1];
	return null;
}

/**
 * Downloads a Drive file as a Blob (for images and other binary content).
 *
 * @param {string} driveId Google Drive file identifier
 * @param {boolean} [supportsAllDrives=true]
 * @return {Promise<Blob>}
 */
export async function downloadFileBlob(driveId, supportsAllDrives = true) {
	await refreshSession();
	const accessToken = getAccessToken();
	if (!accessToken) {
		throw new Error("No access token available");
	}

	const params = new URLSearchParams({
		alt: "media",
		supportsAllDrives: String(supportsAllDrives),
	});

	const response = await fetch(
		`https://www.googleapis.com/drive/v3/files/${driveId}?${params}`,
		{
			headers: { Authorization: `Bearer ${accessToken}` },
		},
	);

	if (!response.ok) {
		throw new Error(`Drive download failed: ${response.status}`);
	}

	return response.blob();
}

/**
 * Fetches a thumbnail blob for a Drive image file.
 *
 * @param {string} fileId
 * @param {string} [thumbnailLink]
 * @return {Promise<Blob>}
 */
export async function fetchDriveImageThumbnailBlob(fileId, thumbnailLink) {
	await refreshSession();
	const accessToken = getAccessToken();
	if (!accessToken) {
		throw new Error("No access token available");
	}

	const authHeaders = { Authorization: `Bearer ${accessToken}` };
	const candidates = [
		thumbnailLink,
		`https://drive.google.com/thumbnail?id=${fileId}&sz=w220`,
	].filter(Boolean);

	for (const url of candidates) {
		try {
			const response = await fetch(url, { headers: authHeaders });
			if (!response.ok) continue;
			const blob = await response.blob();
			if (blob.size > 0) return blob;
		} catch {
			// try next source
		}
	}

	return downloadFileBlob(fileId);
}

/**
 * Uploads a binary file to Google Drive in the given parent folder.
 *
 * @param {{ file: File, parentId: string, name?: string, supportsAllDrives?: boolean }} params
 * @return {Promise<object>} Drive file metadata
 */
export async function uploadBinaryFile({
	file,
	parentId,
	name,
	supportsAllDrives = true,
}) {
	await refreshSession();
	const accessToken = getAccessToken();
	if (!accessToken) {
		throw new Error("No access token available");
	}

	const boundary = "-batch-31415926579323846boundatydnfj111";
	const delimiter = `\r\n--${boundary}\r\n`;
	const close_delim = `\r\n--${boundary}--`;
	const mimeType = file.type || "application/octet-stream";

	const metadata = {
		name: name || file.name,
		mimeType,
		parents: [parentId],
	};

	const metadataPart =
		delimiter +
		"Content-Type: application/json; charset=UTF-8\r\n\r\n" +
		JSON.stringify(metadata);
	const mediaHeader = delimiter + `Content-Type: ${mimeType}\r\n\r\n`;
	const body = new Blob([metadataPart, mediaHeader, file, close_delim]);

	const params = new URLSearchParams({
		uploadType: "multipart",
		fields: fileFields,
		supportsAllDrives: String(supportsAllDrives),
	});

	const response = await fetch(`${driveUploadPath}?${params}`, {
		method: "POST",
		headers: {
			Authorization: `Bearer ${accessToken}`,
			"Content-Type": `multipart/related; boundary="${boundary}"`,
		},
		body,
	});

	if (!response.ok) {
		const errBody = await response.text();
		throw new Error(`Drive upload failed: ${response.status} ${errBody}`);
	}

	return response.json();
}

/**
 * Get the file description. Never rejects
 *
 * @method getFileDescription
 * @param {String} driveId Google Drive file identifier
 * @return {Promise|Object} A promise of the result that returns
 * a file description: {driveId, driveVersion, name, ifid}
 */
export function getFileDescription(driveId) {
	return new Promise((resolve, _reject) => {
		getGapi()
			.client.drive.files.get({
				fileId: driveId,
				fields: fileFields,
				includeItemsFromAllDrives: true,
				supportsAllDrives: true,
			})
			.execute((response) => resolve(formatFileDescription(response)));
	});
}

/**
 * Get the file description. Never rejects
 *
 * @method getFolderId
 * @param {string} the name of the folder
 * @return {String} The driveId of the A promise of the result that returns
 * a file'sid: {driveId, driveVersion, name, ifid}
 */
export async function getFolderId(name = "Fulcrum Documents") {
	try {
		const result = await getGapi().client.drive.files.list({
			q: `name="${name}"`,
			pageSize: 100,
			fields: "nextPageToken, files(id, name, createdTime)",
		});
		const resultBody = JSON.parse(result.body);

		if (resultBody.files.length > 0)
			return _.thread(
				resultBody,
				[_.get, "files"],
				[_.orderBy, "createdTime"],
				_.head,
				[_.get, "id"],
			);
	} catch (err) {
		console.log(err);
	}
}

/**
 * Downloads the content of the file. Can reject
 *
 * @method downloadFile
 * @param {String} driveId Google Drive file identifier
 * @return {Promise|String} A promise of the result that returns
 * a file data string
 */
export function downloadFile(driveId) {
	return withAuthRetry(
		() =>
			new Promise((resolve, reject) => {
				getGapi()
					.client.drive.files.get({
						fileId: driveId,
						alt: "media",
					})
					.then((data) => resolve(data.body), reject);
			}),
	);
}

/**
 * Changes the name of the file on Google Drive. Can reject
 *
 * @method renameFile
 * @param {String} driveId Google Drive file identifier
 * @param {String} newName New name that will be displayed in drive
 * @return {Promise|Object} A promise of the result that returns
 * a file description: {driveId, driveVersion, name, ifid}
 */
export function renameFile(driveId, newName, supportsAllDrives = true) {
	return new Promise((resolve, reject) => {
		getGapi()
			.client.drive.files.update({
				fileId: driveId,
				name: newName,
				fields: fileFields,
				supportsAllDrives,
			})
			.then(
				(response) => resolve(formatFileDescription(response.result)),
				reject,
			);
	});
}

/**
 * Changes the metadata of the file on Google Drive. Can reject
 *
 * @method updateMetadata
 * @param {String} driveId Google Drive file identifier
 * @param {object} metadata New metadata that will be displayed in drive
 * @return {Promise|Object} A promise of the result that returns
 * a file description: {driveId, driveVersion, name, ifid}
 */
export function updateMetadata(driveId, metadata) {
	return new Promise((resolve, reject) => {
		getGapi()
			.client.drive.files.update({
				fileId: driveId,
				...metadata,
				fields: fileFields,
				supportsAllDrives: true,
			})
			.then(
				(response) => resolve(formatFileDescription(response.result)),
				reject,
			);
	});
}

/**
 * Changes the metadata of the file on Google Drive. Can reject
 *
 * @method moveFile
 * @param {String} driveId id of the file to move
 * @param {String} sourceId id of the current parent folder
 * @param {String} targetId id of the new parent folder
 * @return {Promise|Object} A promise of the result that returns
 * a file description: {driveId, driveVersion, name, ifid}
 */
export function moveFile(driveId, sourceId, targetId) {
	return new Promise((resolve, reject) => {
		getGapi()
			.client.drive.files.update({
				fileId: driveId,
				removeParents: sourceId,
				addParents: targetId,
				enforceSingleParent: true,
				fields: fileFields,
				supportsAllDrives: true,
			})
			.then(
				(response) => resolve(formatFileDescription(response.result)),
				reject,
			);
	});
}

/**
 * Removes file completely from drive. Can reject
 *
 * @method deleteFile
 * @param {String} driveId Google Drive file identifier
 * @return {Promise} A promise of the result
 */
export function deleteFile(driveId) {
	return new Promise((resolve, reject) => {
		getGapi()
			.client.drive.files.delete({
				fileId: driveId,
			})
			.then(resolve, reject);
	});
}

/**
 * Removes removes from drive. Can reject
 *
 * @method deleteRevision
 * @param {String} fileId Google Drive file identifier
 * @param {String} revisionId The ID of the revision.
 * @return {Promise} A promise of the result
 */
export function deleteRevision(fileId, revisionId) {
	return new Promise((resolve, reject) => {
		getGapi()
			.client.drive.revisions.delete({
				fileId,
				revisionId,
			})
			.then(resolve, reject);
	});
}

/**
 * Replaces the file content with newData. Can reject
 *
 * @method updateFile
 * @param {String} driveId Google Drive file identifier
 * @param {any} newData Data to put into the file
 * @return {Promise|Object} A promise of the result that returns
 * a story description: {driveId, driveVersion, name, ifid}
 */
export function updateFile(driveId, newData, supportsAllDrives = true) {
	return withAuthRetry(
		() =>
			new Promise((resolve, reject) => {
				getGapi()
					.client.request({
						path: `${driveUploadPath}/${driveId}`,
						method: "PATCH",
						params: {
							uploadType: "media",
							fields: fileFields,
							useContentAsIndexableText: true,
							supportsAllDrives,
						},
						body: newData,
					})
					.then(
						(response) => resolve(formatFileDescription(response.result)),
						reject,
					);
			}),
	);
}

/**
 * Replaces file content and metadata (e.g. name, mimeType) in a single
 * multipart request. The Drive file id stays the same, the previous content
 * remains available as a revision. Can reject
 *
 * @method updateFileMultipart
 * @param {String} driveId Google Drive file identifier
 * @param {String} newData New file content
 * @param {{ name?: string, mimeType?: string }} metadata Metadata to patch
 * @return {Promise|Object} A promise of the result that returns
 * a file description: {driveId, driveVersion, name, ifid}
 */
export function updateFileMultipart(
	driveId,
	newData,
	metadata = {},
	supportsAllDrives = true,
) {
	const boundary = "-batch-31415926579323846boundatydnfj111";
	const delimiter = `\r\n--${boundary}\r\n`;
	const close_delim = `\r\n--${boundary}--`;

	const contentType = metadata.mimeType || "text/markdown";
	const useContentAsIndexableText = contentType.startsWith("text/");
	const multipartRequestBody =
		delimiter +
		"Content-Type: application/json; charset=UTF-8\r\n\r\n" +
		JSON.stringify(metadata) +
		delimiter +
		`Content-Type: ${contentType}; charset=UTF-8\r\n\r\n` +
		newData +
		close_delim;

	return new Promise((resolve, reject) => {
		getGapi()
			.client.request({
				path: `${driveUploadPath}/${driveId}`,
				method: "PATCH",
				params: {
					uploadType: "multipart",
					fields: fileFields,
					useContentAsIndexableText,
					supportsAllDrives,
				},
				headers: {
					"Content-Type": `multipart/related; boundary="${boundary}"`,
				},
				body: multipartRequestBody,
			})
			.then(
				(response) => resolve(formatFileDescription(response.result)),
				reject,
			);
	});
}

/**
 * Replaces the file content with newData. Can reject
 *
 * @method refreshSession
 * @return {Promise|Object} A promise of the result that returns
 * a story description: {driveId, driveVersion, name, ifid}
 */
export function refreshSession(force = false) {
	if (!force && isTokenValid()) {
		return Promise.resolve();
	}
	return forceRefreshAuth();
}

/**
 * Reloads the auth instance
 *
 * @returns {Promise|Object}
 */
export function reloadAuthResponse() {
	return forceRefreshAuth();
}

// helpers

function formatResult(response) {
	console.log(response);
	var stories = [];
	for (let i = 0; i < response.files.length; i++) {
		const file = response.files[i];
		//stories.push(formatFileDescription(file));
		stories.push(file);
	}
	return stories;
}

/**
 * Produces the domain of the current user based on his email. If this is not present it doesn't work.
 * @returns email string
 */
function getDomainOfCurrentUser() {
	const email = getUserEmail();
	const domain = email.split("@")[1];
	if (domain) {
		return domain;
	} else {
		throw new Error("No domain found");
	}
}
