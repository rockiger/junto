/** Custom drag payload so a page can move between the separate sidebar trees. */
export const PAGE_DRAG_TYPE = "application/x-junto-page";

let draggingPageId: string | null = null;

export function setDraggingPageId(pageId: string | null): void {
	draggingPageId = pageId;
}

export function getDraggingPageId(): string | null {
	return draggingPageId;
}
