import { describe, expect, test } from "bun:test";
import { parseEmbedUrl } from "./embedProviders";

describe("parseEmbedUrl", () => {
	test("parses YouTube watch, shortlink, shorts, and timestamp URLs", () => {
		const watch = parseEmbedUrl(
			"https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s",
		);
		expect(watch?.provider).toBe("youtube");
		expect(watch?.embedUrl).toBe(
			"https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=90",
		);

		const shortLink = parseEmbedUrl("https://youtu.be/dQw4w9WgXcQ");
		expect(shortLink?.provider).toBe("youtube");
		expect(shortLink?.id).toBe("dQw4w9WgXcQ");

		const shorts = parseEmbedUrl(
			"https://www.youtube.com/shorts/dQw4w9WgXcQ",
		);
		expect(shorts?.provider).toBe("youtube");
		expect(shorts?.aspectRatio).toBe("9 / 16");
	});

	test("parses X.com and Twitter status URLs", () => {
		const xPost = parseEmbedUrl("https://x.com/jack/status/20");
		expect(xPost?.provider).toBe("x");
		expect(xPost?.id).toBe("20");

		const twitterPost = parseEmbedUrl(
			"https://mobile.twitter.com/jack/status/1234567890",
		);
		expect(twitterPost?.provider).toBe("x");
		expect(twitterPost?.id).toBe("1234567890");
	});

	test("parses Instagram post and reel URLs", () => {
		const post = parseEmbedUrl("https://www.instagram.com/p/Cu12345abc/");
		expect(post?.provider).toBe("instagram");
		expect(post?.embedUrl).toBe(
			"https://www.instagram.com/p/Cu12345abc/embed/captioned/",
		);

		const reel = parseEmbedUrl("https://instagram.com/reel/AbCdEf12345/");
		expect(reel?.provider).toBe("instagram");
		expect(reel?.embedUrl).toBe(
			"https://www.instagram.com/reel/AbCdEf12345/embed/captioned/",
		);
	});

	test("parses Vimeo, Figma, Loom, and CodePen URLs", () => {
		expect(parseEmbedUrl("https://vimeo.com/123456789")?.provider).toBe(
			"vimeo",
		);
		expect(
			parseEmbedUrl("https://www.figma.com/design/abc123XYZ/My-File")
				?.provider,
		).toBe("figma");
		expect(
			parseEmbedUrl("https://www.loom.com/share/abcdef0123456789abcdef01")
				?.provider,
		).toBe("loom");
		expect(
			parseEmbedUrl("https://codepen.io/chriscoyier/pen/gfdDu")?.provider,
		).toBe("codepen");
	});

	test("rejects unsupported or unsafe URLs", () => {
		expect(parseEmbedUrl("javascript:alert(1)")).toBeNull();
		expect(parseEmbedUrl("https://example.com/article")).toBeNull();
		expect(parseEmbedUrl("not a url")).toBeNull();
	});
});
