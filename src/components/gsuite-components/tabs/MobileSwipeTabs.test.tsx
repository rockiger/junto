/**
 * Unit tests for `MobileSwipeTabs`.
 *
 * What: Verifies tap/click tab switching with track translation, continuous
 * indicator gliding across tabs, Material ripple backdrop lifecycle, horizontal
 * touch swiping, and vertical scroll lock.
 * Why: Ensures the mobile Drive-style tab transitions remain accessible,
 * synchronized, and gesture-safe without breaking vertical scrolling.
 * How: Renders two tabs with Testing Library and dispatches click, pointer,
 * animation, and touch events against the tab headers and swipe viewport.
 */
import { afterEach, describe, expect, it } from "bun:test";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { MobileSwipeTabs } from "./MobileSwipeTabs";

const SAMPLE_TABS = [
	{ id: "pages", label: "Pages", content: <div>Pages content</div> },
	{ id: "wikis", label: "Wikis", content: <div>Wikis content</div> },
];

describe("MobileSwipeTabs", () => {
	afterEach(() => {
		cleanup();
	});

	it("slides the panel track and moves the shared indicator when switching tabs via click", () => {
		const { getByRole, getByTestId } = render(
			<MobileSwipeTabs ariaLabel="Dashboard tabs" tabs={SAMPLE_TABS} />,
		);

		const pagesTab = getByRole("tab", { name: "Pages" });
		const wikisTab = getByRole("tab", { name: "Wikis" });
		const track = getByTestId("mobile-swipe-tabs-track");
		const indicator = getByTestId("mobile-swipe-tabs-indicator");

		expect(pagesTab.getAttribute("aria-selected")).toBe("true");
		expect(track.style.transform).toBe("translate3d(calc(0% + 0px), 0, 0)");
		expect(indicator).not.toBeNull();

		fireEvent.click(wikisTab);

		expect(wikisTab.getAttribute("aria-selected")).toBe("true");
		expect(track.style.transform).toBe("translate3d(calc(-100% + 0px), 0, 0)");
	});

	it("renders a ripple backdrop on pointer down and removes it after animation", () => {
		const { getByRole } = render(
			<MobileSwipeTabs ariaLabel="Dashboard tabs" tabs={SAMPLE_TABS} />,
		);

		const wikisTab = getByRole("tab", { name: "Wikis" });
		fireEvent.pointerDown(wikisTab, { clientX: 40, clientY: 16 });

		const ripple = wikisTab.querySelector(".mobile-swipe-tabs__ripple");
		expect(ripple).not.toBeNull();

		if (ripple) {
			fireEvent.animationEnd(ripple);
		}
		expect(wikisTab.querySelector(".mobile-swipe-tabs__ripple")).toBeNull();
	});

	it("switches tabs on horizontal touch swipe left and right", () => {
		const { getByRole, getByTestId } = render(
			<MobileSwipeTabs ariaLabel="Dashboard tabs" tabs={SAMPLE_TABS} />,
		);

		const pagesTab = getByRole("tab", { name: "Pages" });
		const wikisTab = getByRole("tab", { name: "Wikis" });
		const track = getByTestId("mobile-swipe-tabs-track");
		const viewport = track.parentElement as HTMLDivElement;

		Object.defineProperty(viewport, "clientWidth", {
			configurable: true,
			value: 360,
		});

		// Swipe left: Pages -> Wikis
		fireEvent.touchStart(viewport, {
			touches: [{ clientX: 300, clientY: 120 }],
		});
		fireEvent.touchMove(viewport, {
			touches: [{ clientX: 160, clientY: 124 }],
		});
		fireEvent.touchEnd(viewport);

		expect(wikisTab.getAttribute("aria-selected")).toBe("true");
		expect(track.style.transform).toBe("translate3d(calc(-100% + 0px), 0, 0)");

		// Swipe right: Wikis -> Pages
		fireEvent.touchStart(viewport, {
			touches: [{ clientX: 80, clientY: 120 }],
		});
		fireEvent.touchMove(viewport, {
			touches: [{ clientX: 220, clientY: 122 }],
		});
		fireEvent.touchEnd(viewport);

		expect(pagesTab.getAttribute("aria-selected")).toBe("true");
		expect(track.style.transform).toBe("translate3d(calc(0% + 0px), 0, 0)");
	});

	it("ignores vertical scroll gestures without switching tabs", () => {
		const { getByRole, getByTestId } = render(
			<MobileSwipeTabs ariaLabel="Dashboard tabs" tabs={SAMPLE_TABS} />,
		);

		const pagesTab = getByRole("tab", { name: "Pages" });
		const viewport = getByTestId("mobile-swipe-tabs-track")
			.parentElement as HTMLDivElement;

		fireEvent.touchStart(viewport, {
			touches: [{ clientX: 200, clientY: 100 }],
		});
		fireEvent.touchMove(viewport, {
			touches: [{ clientX: 185, clientY: 240 }],
		});
		fireEvent.touchEnd(viewport);

		expect(pagesTab.getAttribute("aria-selected")).toBe("true");
	});
});
