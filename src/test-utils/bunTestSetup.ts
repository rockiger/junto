/**
 * Global Bun test preload.
 *
 * Sets up a Happy DOM browser environment, jest-dom matchers, fake IndexedDB,
 * stylesheet/asset stubs, and the Google API (`window.gapi`) mock so React
 * component and browser-dependent unit tests run under `bun test` without
 * modifying application code.
 */
import { expect } from "bun:test";
import * as matchers from "@testing-library/jest-dom/matchers";
import { Window } from "happy-dom";
import "fake-indexeddb/auto";

expect.extend(matchers);

// Provide a browser-like DOM on globalThis for React Testing Library and renderToDiv tests.
const happyWindow = new Window({ url: "http://localhost:4763/" });

const domGlobals = [
	"window",
	"self",
	"document",
	"navigator",
	"location",
	"history",
	"localStorage",
	"sessionStorage",
	"HTMLElement",
	"HTMLAnchorElement",
	"HTMLButtonElement",
	"HTMLDivElement",
	"HTMLInputElement",
	"HTMLTextAreaElement",
	"HTMLSelectElement",
	"HTMLFormElement",
	"HTMLLIElement",
	"HTMLUListElement",
	"HTMLOListElement",
	"HTMLSpanElement",
	"HTMLParagraphElement",
	"HTMLImageElement",
	"HTMLStyleElement",
	"SVGElement",
	"Element",
	"Node",
	"Text",
	"Comment",
	"DocumentFragment",
	"Document",
	"CharacterData",
	"Event",
	"CustomEvent",
	"UIEvent",
	"MouseEvent",
	"PointerEvent",
	"KeyboardEvent",
	"FocusEvent",
	"InputEvent",
	"ClipboardEvent",
	"DragEvent",
	"MutationObserver",
	"ResizeObserver",
	"IntersectionObserver",
	"DOMParser",
	"XMLSerializer",
	"Range",
	"Selection",
	"NodeFilter",
	"NodeIterator",
	"TreeWalker",
	"getComputedStyle",
	"matchMedia",
	"requestAnimationFrame",
	"cancelAnimationFrame",
] as const;

for (const key of domGlobals) {
	if (key in happyWindow && !(key in globalThis)) {
		const value = (happyWindow as unknown as Record<string, unknown>)[key];
		Object.defineProperty(globalThis, key, {
			value: typeof value === "function" ? value.bind(happyWindow) : value,
			configurable: true,
			writable: true,
		});
	}
}

// Preserve constructors (bind turns constructors into non-constructable functions).
const constructors = [
	"HTMLElement",
	"HTMLAnchorElement",
	"HTMLButtonElement",
	"HTMLDivElement",
	"HTMLInputElement",
	"HTMLTextAreaElement",
	"HTMLSelectElement",
	"HTMLFormElement",
	"HTMLLIElement",
	"HTMLUListElement",
	"HTMLOListElement",
	"HTMLSpanElement",
	"HTMLParagraphElement",
	"HTMLImageElement",
	"HTMLStyleElement",
	"SVGElement",
	"Element",
	"Node",
	"Text",
	"Comment",
	"DocumentFragment",
	"Document",
	"CharacterData",
	"Event",
	"CustomEvent",
	"UIEvent",
	"MouseEvent",
	"PointerEvent",
	"KeyboardEvent",
	"FocusEvent",
	"InputEvent",
	"ClipboardEvent",
	"DragEvent",
	"MutationObserver",
	"ResizeObserver",
	"IntersectionObserver",
	"DOMParser",
	"XMLSerializer",
	"Range",
	"Selection",
	"NodeFilter",
	"NodeIterator",
	"TreeWalker",
] as const;

for (const key of constructors) {
	if (key in happyWindow) {
		Object.defineProperty(globalThis, key, {
			value: (happyWindow as unknown as Record<string, unknown>)[key],
			configurable: true,
			writable: true,
		});
	}
}

// Provide a minimal matchMedia polyfill if Happy DOM's window lacks it.
if (typeof globalThis.window.matchMedia !== "function") {
	const matchMediaStub = (query: string) => ({
		matches: false,
		media: query,
		onchange: null,
		addListener: () => {},
		removeListener: () => {},
		addEventListener: () => {},
		removeEventListener: () => {},
		dispatchEvent: () => false,
	});
	(globalThis.window as unknown as Record<string, unknown>).matchMedia =
		matchMediaStub;
	(globalThis as unknown as Record<string, unknown>).matchMedia =
		matchMediaStub;
}

// Stub SCSS/SASS/CSS imports so components importing stylesheets load in Bun tests.
Bun.plugin({
	name: "style-stub",
	setup(build) {
		build.onLoad({ filter: /\.(s?css|sass)$/ }, () => ({
			contents: "export default {};",
			loader: "js",
		}));
	},
});

// Mock Google API global (`window.gapi`) used by Drive/Auth helpers.
const auth2Instance = {
	isSignedIn: {
		get: () => false,
		listen: () => {},
	},
	signIn: () => Promise.resolve(),
	signOut: () => Promise.resolve(),
	currentUser: {
		get: () => ({
			getAuthResponse: () => ({ access_token: "" }),
			reloadAuthResponse: () => Promise.resolve({ access_token: "" }),
		}),
	},
};

(globalThis.window as unknown as Record<string, unknown>).gapi = {
	load: (_name: string, callback?: () => void) => {
		if (callback) {
			callback();
		}
	},
	client: {
		init: () => Promise.resolve(),
		setToken: () => {},
	},
	auth2: {
		getAuthInstance: () => auth2Instance,
	},
	auth: {
		getToken: () => null,
	},
};
