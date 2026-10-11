import { describe, expect, it } from "bun:test";
import { resolveRemoteUpdate } from "./remotePageUpdate";

const createdAt = "2026-10-11T17:00:00.000Z";
const viewedAt = "2026-10-11T17:00:01.500Z";

describe("resolveRemoteUpdate", () => {
	it("ignores a newer modifiedTime when the content is unchanged", () => {
		expect(
			resolveRemoteUpdate({
				knownModifiedTime: createdAt,
				remoteModifiedTime: viewedAt,
				knownContent: "",
				remoteContent: "",
			}),
		).toEqual({
			hasUpdate: false,
			knownModifiedTime: viewedAt,
		});
	});

	it("reports an update when a newer modifiedTime has different content", () => {
		expect(
			resolveRemoteUpdate({
				knownModifiedTime: createdAt,
				remoteModifiedTime: viewedAt,
				knownContent: "",
				remoteContent: "Hello\n",
			}),
		).toEqual({
			hasUpdate: true,
			knownModifiedTime: createdAt,
		});
	});

	it("ignores a remote time that is not newer", () => {
		expect(
			resolveRemoteUpdate({
				knownModifiedTime: viewedAt,
				remoteModifiedTime: createdAt,
				knownContent: "Hello\n",
				remoteContent: "Changed\n",
			}),
		).toEqual({
			hasUpdate: false,
			knownModifiedTime: viewedAt,
		});
	});
});
