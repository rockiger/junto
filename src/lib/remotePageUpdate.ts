type RemoteUpdateInput = {
	knownModifiedTime: string;
	remoteModifiedTime: string;
	knownContent: string;
	remoteContent: string;
};

type RemoteUpdateResult = {
	hasUpdate: boolean;
	knownModifiedTime: string;
};

/**
 * Drive bumps `modifiedTime` for metadata writes such as `viewedByMeTime`.
 * That is not a content change, so a newer timestamp only counts when the
 * body differs from the copy we already have.
 */
export function resolveRemoteUpdate(
	input: RemoteUpdateInput,
): RemoteUpdateResult {
	const { knownModifiedTime, remoteModifiedTime, knownContent, remoteContent } =
		input;

	if (!remoteModifiedTime || remoteModifiedTime <= knownModifiedTime) {
		return { hasUpdate: false, knownModifiedTime };
	}

	if (remoteContent === knownContent) {
		return { hasUpdate: false, knownModifiedTime: remoteModifiedTime };
	}

	return { hasUpdate: true, knownModifiedTime };
}
