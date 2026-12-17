/**
 * Mobile swipeable tabs modeled after the native Google Drive Android app.
 *
 * What: Wraps React Aria `Tabs` with a Material-style ripple backdrop on each
 * tab, a single continuous indicator bar gliding across tabs, and a
 * horizontally sliding/swipeable panel track.
 * Why: Default React Aria tabs swap panels instantaneously, and a per-tab
 * indicator clipped inside each tab cannot visibly leave the start tab and
 * enter the target tab with a single unified motion curve.
 * How: Measures each tab label's geometry relative to the `TabList` container
 * so one shared indicator bar animates smoothly (and interpolates live during
 * touch drags) with the exact same timing curve as the sliding panel track.
 */
import clsx from "clsx";
import {
	type Key,
	type PointerEvent,
	type ReactNode,
	type TouchEvent,
	type TransitionEvent,
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { Tab, TabList, TabPanel, Tabs } from "react-aria-components";
import "./mobile-swipe-tabs.css";

/** Single tab definition rendered by `MobileSwipeTabs`. */
export interface MobileSwipeTabItem {
	id: string;
	label: string;
	content: ReactNode;
	panelClassName?: string;
}

/** Props for `MobileSwipeTabs`. */
export interface MobileSwipeTabsProps {
	ariaLabel?: string;
	tabs: MobileSwipeTabItem[];
	defaultSelectedId?: string;
	/** Optional slot rendered between the sticky `TabList` and the swipeable panels. */
	between?: ReactNode;
	className?: string;
}

/** Ephemeral ripple instance spawned at the user's press coordinates. */
interface TabRipple {
	id: number;
	tabId: string;
	x: number;
	y: number;
	size: number;
}

/** Measured horizontal geometry of a tab label relative to the tab list wrapper. */
interface IndicatorRect {
	left: number;
	width: number;
}

/** Internal gesture tracking state for a single active touch sequence. */
interface TouchGestureState {
	startX: number;
	startY: number;
	startTime: number;
	lock: "undecided" | "horizontal" | "vertical";
	containerWidth: number;
}

const SWIPE_LOCK_THRESHOLD_PX = 10;
const SWIPE_COMMIT_RATIO = 0.22;
const SWIPE_VELOCITY_THRESHOLD_PX_PER_MS = 0.35;
const SWIPE_VELOCITY_MIN_DISTANCE_PX = 24;
const OVERSCROLL_RESISTANCE = 0.25;
const MAX_OVERSCROLL_PX = 48;
const TRANSITION_FALLBACK_MS = 350;

/**
 * Computes damped horizontal offset so swiping past the first or last tab feels
 * like Android edge resistance instead of hard-clamping.
 */
function applyEdgeResistance(
	dx: number,
	activeIndex: number,
	tabCount: number,
): number {
	const atStartPullingRight = activeIndex === 0 && dx > 0;
	const atEndPullingLeft = activeIndex === tabCount - 1 && dx < 0;

	if (atStartPullingRight || atEndPullingLeft) {
		const damped = dx * OVERSCROLL_RESISTANCE;
		return Math.max(-MAX_OVERSCROLL_PX, Math.min(MAX_OVERSCROLL_PX, damped));
	}
	return dx;
}

/**
 * Computes the indicator's live `{ left, width }` position by interpolating
 * between the active tab and its neighbor during a horizontal touch drag.
 */
function getInterpolatedIndicatorRect(
	rects: IndicatorRect[],
	activeIndex: number,
	dragOffsetPx: number,
	viewportWidth: number,
): IndicatorRect | null {
	const current = rects[activeIndex];
	if (!current) return null;
	if (dragOffsetPx === 0 || viewportWidth <= 0) return current;

	const direction = dragOffsetPx < 0 ? 1 : -1;
	const targetIndex = activeIndex + direction;
	const target = rects[targetIndex];
	if (!target) {
		// Overscroll past edge: nudge indicator slightly with the same damped offset.
		return {
			left: current.left - dragOffsetPx * 0.25,
			width: current.width,
		};
	}

	const progress = Math.min(1, Math.abs(dragOffsetPx) / viewportWidth);
	return {
		left: current.left + (target.left - current.left) * progress,
		width: current.width + (target.width - current.width) * progress,
	};
}

/**
 * Renders Material-3-inspired mobile tabs with tap ripple backdrop, a single
 * continuous selection indicator gliding across tabs, directional content slide,
 * and horizontal touch swipe.
 */
export function MobileSwipeTabs({
	ariaLabel = "Tabs",
	tabs,
	defaultSelectedId,
	between,
	className,
}: MobileSwipeTabsProps) {
	const initialId = defaultSelectedId ?? tabs[0]?.id ?? "";
	const [selectedId, setSelectedId] = useState<string>(initialId);
	const [dragOffsetPx, setDragOffsetPx] = useState(0);
	const [isDragging, setIsDragging] = useState(false);
	const [isTransitioning, setIsTransitioning] = useState(false);
	const [ripples, setRipples] = useState<TabRipple[]>([]);
	const [labelRects, setLabelRects] = useState<IndicatorRect[]>([]);
	const [indicatorReady, setIndicatorReady] = useState(false);

	const tabListWrapperRef = useRef<HTMLDivElement>(null);
	const labelRefs = useRef<Array<HTMLSpanElement | null>>([]);
	const viewportRef = useRef<HTMLDivElement>(null);
	const gestureRef = useRef<TouchGestureState | null>(null);
	const rippleIdRef = useRef(0);
	const transitionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
		null,
	);

	const activeIndex = Math.max(
		0,
		tabs.findIndex((tab) => tab.id === selectedId),
	);

	/**
	 * Measures every tab label relative to the tab list wrapper so the shared
	 * indicator bar aligns exactly with each label without clipping at tab edges.
	 */
	const measureLabels = useCallback(() => {
		const wrapper = tabListWrapperRef.current;
		if (!wrapper) return;
		const wrapperRect = wrapper.getBoundingClientRect();
		const nextRects = tabs.map((_, index) => {
			const labelEl = labelRefs.current[index];
			if (!labelEl) return { left: 0, width: 0 };
			const rect = labelEl.getBoundingClientRect();
			return {
				left: rect.left - wrapperRect.left,
				width: rect.width,
			};
		});
		setLabelRects(nextRects);
	}, [tabs]);

	// Measure synchronously before paint and re-measure whenever the tab bar resizes.
	useLayoutEffect(() => {
		measureLabels();
		// Enable indicator transitions only after the initial position is painted
		// so the indicator does not slide in from x=0 on first mount.
		const frameId = requestAnimationFrame(() => {
			setIndicatorReady(true);
		});

		const wrapper = tabListWrapperRef.current;
		if (!wrapper || typeof ResizeObserver === "undefined") {
			return () => cancelAnimationFrame(frameId);
		}
		const observer = new ResizeObserver(() => {
			measureLabels();
		});
		observer.observe(wrapper);

		return () => {
			cancelAnimationFrame(frameId);
			observer.disconnect();
		};
	}, [measureLabels]);

	// Clean up any pending transition fallback timer on unmount.
	useEffect(() => {
		return () => {
			if (transitionTimeoutRef.current !== null) {
				clearTimeout(transitionTimeoutRef.current);
			}
		};
	}, []);

	/**
	 * Marks a slide transition as active and arms a fallback timer so inactive
	 * panels collapse even when `prefers-reduced-motion` suppresses `transitionend`.
	 */
	const startSlideTransition = () => {
		setIsTransitioning(true);
		if (transitionTimeoutRef.current !== null) {
			clearTimeout(transitionTimeoutRef.current);
		}
		transitionTimeoutRef.current = setTimeout(() => {
			setIsTransitioning(false);
			transitionTimeoutRef.current = null;
		}, TRANSITION_FALLBACK_MS);
	};

	/**
	 * Handles React Aria tab selection changes (tap, click, or keyboard arrows).
	 */
	const handleSelectionChange = (key: Key) => {
		const nextId = String(key);
		if (nextId === selectedId) return;
		startSlideTransition();
		setSelectedId(nextId);
	};

	/**
	 * Spawns a circular Material ripple backdrop originating at the pointer press
	 * position inside the pressed tab.
	 */
	const handleTabPointerDown = (
		tabId: string,
		event: PointerEvent<HTMLDivElement>,
	) => {
		const rect = event.currentTarget.getBoundingClientRect();
		const x = event.clientX - rect.left;
		const y = event.clientY - rect.top;
		const maxDistanceX = Math.max(x, rect.width - x);
		const maxDistanceY = Math.max(y, rect.height - y);
		const size = Math.hypot(maxDistanceX, maxDistanceY) * 2;

		rippleIdRef.current += 1;
		const id = rippleIdRef.current;
		setRipples((prev) => [...prev, { id, tabId, x, y, size }]);
	};

	/** Removes a finished ripple once its CSS keyframe animation completes. */
	const removeRipple = (rippleId: number) => {
		setRipples((prev) => prev.filter((ripple) => ripple.id !== rippleId));
	};

	/** Begins tracking a single-finger touch gesture on the panel viewport. */
	const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
		if (event.touches.length !== 1 || tabs.length < 2) return;
		const touch = event.touches[0];
		gestureRef.current = {
			startX: touch.clientX,
			startY: touch.clientY,
			startTime: Date.now(),
			lock: "undecided",
			containerWidth: viewportRef.current?.clientWidth || window.innerWidth,
		};
	};

	/**
	 * Locks the gesture axis on first significant movement so vertical scrolling
	 * stays native while horizontal drags move the panel track and indicator 1:1.
	 */
	const handleTouchMove = (event: TouchEvent<HTMLDivElement>) => {
		const gesture = gestureRef.current;
		if (!gesture || event.touches.length !== 1) return;

		const touch = event.touches[0];
		const dx = touch.clientX - gesture.startX;
		const dy = touch.clientY - gesture.startY;

		if (gesture.lock === "undecided") {
			if (
				Math.abs(dx) < SWIPE_LOCK_THRESHOLD_PX &&
				Math.abs(dy) < SWIPE_LOCK_THRESHOLD_PX
			) {
				return;
			}
			if (Math.abs(dy) >= Math.abs(dx)) {
				gesture.lock = "vertical";
				return;
			}
			gesture.lock = "horizontal";
			setIsDragging(true);
		}

		if (gesture.lock !== "horizontal") return;

		const offset = applyEdgeResistance(dx, activeIndex, tabs.length);
		setDragOffsetPx(offset);
	};

	/**
	 * Commits a tab switch when the horizontal swipe exceeds the distance or
	 * velocity threshold, otherwise snaps back to the current tab.
	 */
	const finishTouchGesture = (cancelled: boolean) => {
		const gesture = gestureRef.current;
		gestureRef.current = null;
		if (!gesture || gesture.lock !== "horizontal") {
			return;
		}

		const elapsed = Math.max(1, Date.now() - gesture.startTime);
		const velocity = dragOffsetPx / elapsed;
		const width = Math.max(1, gesture.containerWidth);

		let nextIndex = activeIndex;
		if (!cancelled) {
			const movedEnough = Math.abs(dragOffsetPx) >= width * SWIPE_COMMIT_RATIO;
			const flickedEnough =
				Math.abs(velocity) >= SWIPE_VELOCITY_THRESHOLD_PX_PER_MS &&
				Math.abs(dragOffsetPx) >= SWIPE_VELOCITY_MIN_DISTANCE_PX;

			if (movedEnough || flickedEnough) {
				if (dragOffsetPx < 0 && activeIndex < tabs.length - 1) {
					nextIndex = activeIndex + 1;
				} else if (dragOffsetPx > 0 && activeIndex > 0) {
					nextIndex = activeIndex - 1;
				}
			}
		}

		setIsDragging(false);
		setDragOffsetPx(0);
		startSlideTransition();

		const nextTab = tabs[nextIndex];
		if (nextTab && nextTab.id !== selectedId) {
			setSelectedId(nextTab.id);
		}
	};

	/** Ends transition state once the horizontal track transform finishes. */
	const handleTrackTransitionEnd = (event: TransitionEvent<HTMLDivElement>) => {
		if (
			event.target !== event.currentTarget ||
			event.propertyName !== "transform"
		) {
			return;
		}
		if (transitionTimeoutRef.current !== null) {
			clearTimeout(transitionTimeoutRef.current);
			transitionTimeoutRef.current = null;
		}
		setIsTransitioning(false);
	};

	// Keep inactive panels full-height while sliding/dragging so both panels
	// animate cleanly; collapse them when idle so page scroll height matches the active tab.
	const showInactivePanels = isDragging || isTransitioning;

	const viewportWidth =
		gestureRef.current?.containerWidth ||
		viewportRef.current?.clientWidth ||
		0;

	const indicatorRect = getInterpolatedIndicatorRect(
		labelRects,
		activeIndex,
		isDragging ? dragOffsetPx : 0,
		viewportWidth,
	);

	return (
		<Tabs
			className={clsx("w-full", className)}
			selectedKey={selectedId}
			onSelectionChange={handleSelectionChange}
		>
			<div
				ref={tabListWrapperRef}
				className="bg-surface-container border-divider sticky top-0 z-10 w-full border-b lg:static"
			>
				<TabList aria-label={ariaLabel} className="flex w-full justify-around">
					{tabs.map((tab, index) => {
						const tabRipples = ripples.filter(
							(ripple) => ripple.tabId === tab.id,
						);
						return (
							<Tab
								key={tab.id}
								id={tab.id}
								onPointerDown={(event) => handleTabPointerDown(tab.id, event)}
								className={clsx(
									"mobile-swipe-tabs__tab relative flex min-w-0 flex-1 cursor-pointer flex-col items-center py-3.5 text-fg-muted outline-none transition-colors duration-200",
									"data-hovered:bg-tab-selected/5 data-pressed:bg-tab-selected/10",
									"data-focus-visible:ring-2 data-focus-visible:ring-accent/35 data-focus-visible:ring-offset-2 data-focus-visible:ring-offset-surface-container",
									"data-selected:text-tab-selected",
								)}
							>
								<span
									aria-hidden="true"
									className="pointer-events-none absolute inset-0 overflow-hidden"
								>
									{tabRipples.map((ripple) => (
										<span
											key={ripple.id}
											className="mobile-swipe-tabs__ripple"
											style={{
												left: `${ripple.x}px`,
												top: `${ripple.y}px`,
												width: `${ripple.size}px`,
												height: `${ripple.size}px`,
											}}
											onAnimationEnd={() => removeRipple(ripple.id)}
										/>
									))}
								</span>
								<span
									ref={(el) => {
										labelRefs.current[index] = el;
									}}
									className="relative z-1 px-0.5 text-sm font-medium"
								>
									{tab.label}
								</span>
							</Tab>
						);
					})}
				</TabList>

				{indicatorRect && (
					<span
						aria-hidden="true"
						data-testid="mobile-swipe-tabs-indicator"
						className={clsx(
							"mobile-swipe-tabs__indicator bg-tab-selected pointer-events-none absolute bottom-0 left-0 h-[3px] rounded-t-full",
							(!indicatorReady || isDragging) &&
								"mobile-swipe-tabs__indicator--instant",
						)}
						style={{
							transform: `translate3d(${indicatorRect.left}px, 0, 0)`,
							width: `${indicatorRect.width}px`,
						}}
					/>
				)}
			</div>

			{between}

			<div
				ref={viewportRef}
				className="w-full touch-pan-y overflow-x-clip"
				onTouchStart={handleTouchStart}
				onTouchMove={handleTouchMove}
				onTouchEnd={() => finishTouchGesture(false)}
				onTouchCancel={() => finishTouchGesture(true)}
			>
				<div
					data-testid="mobile-swipe-tabs-track"
					className={clsx(
						"mobile-swipe-tabs__track flex w-full items-start will-change-transform",
						isDragging && "mobile-swipe-tabs__track--dragging",
					)}
					style={{
						transform: `translate3d(calc(${-activeIndex * 100}% + ${dragOffsetPx}px), 0, 0)`,
					}}
					onTransitionEnd={handleTrackTransitionEnd}
				>
					{tabs.map((tab, index) => {
						const isActive = index === activeIndex;
						return (
							<TabPanel
								key={tab.id}
								id={tab.id}
								shouldForceMount
								className={clsx(
									"w-full shrink-0 outline-none",
									!isActive && !showInactivePanels && "max-h-0 overflow-hidden",
									tab.panelClassName,
								)}
							>
								{tab.content}
							</TabPanel>
						);
					})}
				</div>
			</div>
		</Tabs>
	);
}
