import { Link, type LinkProps } from "@tanstack/react-router"
import PlusIcon from "mdi-react/PlusIcon"
import { useEffect, useRef, useState } from "react"

const MOBILE_MQ = "(max-width: 949px)"
const SCROLL_SHOW_HIDE_PX = 10
const DEFAULT_BOTTOM_OFFSET = "calc(1.25rem + env(safe-area-inset-bottom, 0px))"
const FAB_BUTTON_CLASS_NAME =
	"flex size-20 cursor-pointer items-center justify-center rounded-2xl bg-icon-blue-light text-icon-blue shadow-lg/30 outline-none transition-transform active:scale-95 focus-visible:ring-4 focus-visible:ring-accent-light disabled:cursor-not-allowed disabled:opacity-50"

type MobileCreateFabBaseProps = {
	ariaLabel: string
	title: string
	/** CSS bottom offset, e.g. to clear the mobile bottom nav bar on overview pages. */
	bottomOffset?: string
}

type MobileCreateFabLinkProps = MobileCreateFabBaseProps & {
	to: NonNullable<LinkProps["to"]>
	onClick?: never
	disabled?: never
}

type MobileCreateFabButtonProps = MobileCreateFabBaseProps & {
	to?: never
	onClick: () => void
	disabled?: boolean
}

export type MobileCreateFabProps =
	| MobileCreateFabLinkProps
	| MobileCreateFabButtonProps

/**
 * Tracks whether the mobile floating action button should be visible based on
 * vertical scroll direction.
 *
 * Why: Keeps reading and browsing uncluttered on small viewports by hiding the
 * FAB while scrolling down and bringing it back as soon as the user scrolls up
 * or reaches the top.
 *
 * How: Accumulates scroll deltas via `requestAnimationFrame` on narrow
 * viewports (`max-width: 949px`) and toggles visibility once the net delta
 * crosses `SCROLL_SHOW_HIDE_PX`.
 */
function useScrollHideFabLinks() {
	const [fabVisible, setFabVisible] = useState(true)
	const visibleRef = useRef(true)
	const lastY = useRef(0)
	const downAccum = useRef(0)
	const upAccum = useRef(0)
	const rafId = useRef<number | null>(null)

	useEffect(() => {
		const mq = window.matchMedia(MOBILE_MQ)

		const setVisible = (next: boolean) => {
			if (visibleRef.current === next) return
			visibleRef.current = next
			setFabVisible(next)
		}

		const resetAccumulatorsAtTop = (y: number) => {
			if (y <= 0) {
				downAccum.current = 0
				upAccum.current = 0
				setVisible(true)
			}
		}

		const onScrollFrame = () => {
			if (!mq.matches) return

			const y = window.scrollY
			resetAccumulatorsAtTop(y)

			const delta = y - lastY.current
			lastY.current = y

			if (delta === 0) return

			if (delta > 0) {
				downAccum.current += delta
				upAccum.current = 0
				if (downAccum.current >= SCROLL_SHOW_HIDE_PX && visibleRef.current) {
					setVisible(false)
					downAccum.current = 0
				}
			} else {
				upAccum.current += -delta
				downAccum.current = 0
				if (upAccum.current >= SCROLL_SHOW_HIDE_PX && !visibleRef.current) {
					setVisible(true)
					upAccum.current = 0
				}
			}
		}

		const onScroll = () => {
			if (!mq.matches) return
			if (rafId.current != null) return
			rafId.current = requestAnimationFrame(() => {
				rafId.current = null
				onScrollFrame()
			})
		}

		const applyMq = () => {
			if (!mq.matches) {
				downAccum.current = 0
				upAccum.current = 0
				lastY.current = window.scrollY
				setVisible(true)
				return
			}
			lastY.current = window.scrollY
			resetAccumulatorsAtTop(lastY.current)
		}

		applyMq()
		mq.addEventListener("change", applyMq)
		window.addEventListener("scroll", onScroll, { passive: true })

		return () => {
			mq.removeEventListener("change", applyMq)
			window.removeEventListener("scroll", onScroll)
			if (rafId.current != null) {
				cancelAnimationFrame(rafId.current)
			}
		}
	}, [])

	return fabVisible
}

/**
 * Floating `+` action button shown on mobile viewports (`lg:hidden`).
 *
 * Why: Provides a consistent primary creation affordance across both overview
 * pages (creating a new wiki/page via route link) and wiki pages (creating a
 * subpage via action handler).
 *
 * How: Renders either a router `<Link>` when `to` is passed or a `<button>`
 * when `onClick` is passed, wrapped in a fixed container that fades and slides
 * out on downward scroll via `useScrollHideFabLinks`.
 */
export function MobileCreateFab(props: MobileCreateFabProps) {
	const fabVisible = useScrollHideFabLinks()
	const bottomOffset = props.bottomOffset ?? DEFAULT_BOTTOM_OFFSET

	return (
		<div
			className="fixed right-5 z-10 flex flex-col gap-3 transition-[opacity,transform] duration-200 ease-out lg:hidden"
			style={{
				bottom: bottomOffset,
				opacity: fabVisible ? 1 : 0,
				transform: fabVisible ? "translateY(0)" : "translateY(12px)",
				pointerEvents: fabVisible ? undefined : ("none" as const),
			}}
			aria-hidden={!fabVisible}
		>
			{"to" in props && props.to ? (
				<Link
					className={FAB_BUTTON_CLASS_NAME}
					aria-label={props.ariaLabel}
					title={props.title}
					to={props.to}
					tabIndex={fabVisible ? 0 : -1}
				>
					<PlusIcon size={36} />
				</Link>
			) : (
				<button
					type="button"
					className={FAB_BUTTON_CLASS_NAME}
					aria-label={props.ariaLabel}
					title={props.title}
					onClick={props.onClick}
					disabled={props.disabled}
					tabIndex={fabVisible ? 0 : -1}
				>
					<PlusIcon size={36} />
				</button>
			)}
		</div>
	)
}
