import { Link, useRouterState } from "@tanstack/react-router"
import clsx from "clsx"
import Header from "components/app/header"
import {
	type SearchSlot,
	useSearchUI,
} from "components/app/header/search-ui-context"
import Sidebar from "components/app/sidebar"
import { Hint } from "components/gsuite-components/hint"
import { DashboardMobileDock } from "components/Home/dashboard-mobile"
import { useGoogleAuth } from "lib/googleAuth"
import { useIsDesktop } from "lib/hooks/useMediaQuery"
import PlusIcon from "mdi-react/PlusIcon"
import {
	type ReactNode,
	startTransition,
	useEffect,
	useLayoutEffect,
	useRef,
} from "react"
import logo from "../../static/logo_48.svg"

const DASHBOARD_HEADLINE = "Welcome to Fulcrum Wiki"
const SEARCH_HEADLINE = "Search results"

/** Headlines for overview routes — must match SidebarItem `name` values. */
const SECTION_HEADLINES: Record<string, string> = {
	"/archive": "Archive",
	"/shared-with-me": "Shared with me",
	"/starred": "Starred",
}

export type AppLayoutProps = {
	children: ReactNode
	isPageEditor: boolean
}

/**
 * Persistent authenticated application shell shared across dashboard overview
 * routes and the wiki page editor.
 *
 * What: Renders the desktop grid, logo, header, "New" button, sidebar, optional
 * dashboard headline + mobile dock, and the `#main-content` scroll container.
 * Why: Keeping one shell mounted in `/_app` prevents React from destroying and
 * rebuilding `<Header />`, `<Sidebar />`, and the sidebar wiki tree DOM (plus
 * losing manual expand/collapse and scroll state) when switching between
 * `/home` and `/page/$id`.
 * How: Switches grid template areas, container IDs (`#dashboard-layout` vs
 * `#focus-layout`), and main-content scroll classes based on `isPageEditor`
 * while keeping `<Header />`, `<Sidebar />`, and `<main>` in stable child slots.
 */
export default function AppLayout({ children, isPageEditor }: AppLayoutProps) {
	const pathname = useRouterState({ select: (s) => s.location.pathname })
	const isSearchPage = pathname === "/search"
	const sectionHeadline = SECTION_HEADLINES[pathname]
	const { isSignedIn } = useGoogleAuth()
	const { isSearchFieldActive, setIsSearchFieldActive, setActiveSearchSlot } =
		useSearchUI()
	const isDesktop = useIsDesktop()
	const isSearchFieldActiveRef = useRef(isSearchFieldActive)
	const layoutRef = useRef<HTMLDivElement>(null)
	const mainContentRef = useRef<HTMLElement>(null)
	const prevRouteKeyRef = useRef(`${isPageEditor ? "page" : "dash"}:${pathname}`)

	useEffect(() => {
		isSearchFieldActiveRef.current = isSearchFieldActive
	}, [isSearchFieldActive])

	// Synchronize scroll position and `data-main-scrolled` before paint so
	// header/inline search fields never flash or animate out of sync on route entry.
	useLayoutEffect(() => {
		const main = mainContentRef.current
		const layout = layoutRef.current
		if (!main || !layout) return

		const routeKey = `${isPageEditor ? "page" : "dash"}:${pathname}`
		const routeChanged = prevRouteKeyRef.current !== routeKey
		if (routeChanged) {
			prevRouteKeyRef.current = routeKey
			main.scrollTop = 0
		}

		delete layout.dataset.scrollAnimate

		if (isPageEditor) {
			delete layout.dataset.mainScrolled
			startTransition(() => {
				setActiveSearchSlot("header")
			})
			return
		}

		let lastSlot: SearchSlot | null = null

		const syncScrolledDom = (scrolled: boolean) => {
			layout.dataset.mainScrolled = scrolled ? "true" : "false"

			const headlineCenter = layout.querySelector<HTMLElement>(
				".dashboard-headline__center",
			)
			const headlineLeft = layout.querySelector<HTMLElement>(
				".dashboard-headline__left",
			)
			headlineCenter?.setAttribute("aria-hidden", scrolled ? "true" : "false")
			headlineLeft?.setAttribute("aria-hidden", scrolled ? "false" : "true")
		}

		const onScroll = () => {
			const scrolled = main.scrollTop > 0
			const nextSlot: SearchSlot =
				isDesktop && pathname === "/home" && !scrolled ? "inline" : "header"
			if (nextSlot !== lastSlot) {
				lastSlot = nextSlot
				startTransition(() => {
					setActiveSearchSlot(nextSlot)
				})
			}

			const isScrolled = layout.dataset.mainScrolled === "true"
			if (scrolled === isScrolled) return

			syncScrolledDom(scrolled)

			if (scrolled && isSearchFieldActiveRef.current) {
				setIsSearchFieldActive(false)
			}
		}

		syncScrolledDom(main.scrollTop > 0)
		onScroll()

		let frame1 = 0
		let frame2 = 0
		frame1 = requestAnimationFrame(() => {
			frame2 = requestAnimationFrame(() => {
				layout.dataset.scrollAnimate = "true"
			})
		})

		main.addEventListener("scroll", onScroll, { passive: true })
		return () => {
			cancelAnimationFrame(frame1)
			cancelAnimationFrame(frame2)
			main.removeEventListener("scroll", onScroll)
			delete layout.dataset.scrollAnimate
			delete layout.dataset.mainScrolled
		}
	}, [
		isDesktop,
		isPageEditor,
		pathname,
		setActiveSearchSlot,
		setIsSearchFieldActive,
	])

	return (
		<div
			ref={layoutRef}
			id={isPageEditor ? "focus-layout" : "dashboard-layout"}
			className={
				isPageEditor
					? clsx(
							"flex min-h-dvh flex-col bg-surface-paper",
							"lg:grid lg:h-screen lg:overflow-hidden",
							"[grid-template-areas:'logo_navigation''newbutton_main''sidebar_main']",
							"lg:grid-cols-[256px_1fr] lg:grid-rows-[64px_auto_1fr] lg:bg-surface-container",
						)
					: "lg:grid [grid-template-areas:'logo_navigation''newbutton_headline''sidebar_main'] lg:grid-cols-[256px_1fr] lg:grid-rows-[64px_auto_1fr] lg:h-screen lg:overflow-hidden"
			}
		>
			<Link
				id="logo"
				className="hidden items-center pl-6 text-xl font-normal text-fg-default no-underline lg:flex"
				style={{ gridArea: "logo" }}
				to={isSignedIn ? "/home" : "/"}
			>
				<img
					className={clsx("mr-3 max-h-6 md:max-h-10")}
					src={logo}
					alt="App logo"
				/>
				<div>Fulcrum Wiki</div>
			</Link>
			<Header />
			<div
				id="newbutton"
				className="hidden pb-4 pt-2 px-4 lg:block"
				style={{ gridArea: "newbutton" }}
			>
				<Hint id="new_page" scope="dashboard">
					<Link
						className={clsx(
							"bg-surface-paper inline-flex items-center font-medium gap-3 justify-center rounded-2xl shadow-md/50 outline-none px-4 py-4 focus-visible:ring-4 focus-visible:ring-accent-light hover:bg-surface-hover",
							isPageEditor && "text-sm",
						)}
						aria-label="New wiki or page (c)"
						title="New (c)"
						to="/new"
					>
						<PlusIcon size={24} />
						<span className={isPageEditor ? "leading-0" : undefined}>New</span>
					</Link>
				</Hint>
			</div>
			{!isPageEditor ? (
				<div
					id="headline"
					className="hidden px-6 pt-6 lg:bg-surface-paper lg:rounded-t-2xl lg:block"
					style={{ gridArea: "headline" }}
				>
					{isSearchPage ? (
						<h1 className="m-0 text-left text-2xl font-medium text-text-muted">
							{SEARCH_HEADLINE}
						</h1>
					) : sectionHeadline ? (
						<h1 className="m-0 text-left text-2xl font-medium text-text-muted">
							{sectionHeadline}
						</h1>
					) : (
						<h1 className="dashboard-headline font-medium text-2xl text-text-muted">
							<span className="dashboard-headline__center">
								<Hint id="dashboard" scope="dashboard">
									<span>{DASHBOARD_HEADLINE}</span>
								</Hint>
							</span>
							<span
								className="dashboard-headline__left pointer-events-none"
								aria-hidden="true"
							>
								{DASHBOARD_HEADLINE}
							</span>
						</h1>
					)}
				</div>
			) : null}
			<Sidebar />
			<main
				ref={mainContentRef}
				id="main-content"
				tabIndex={-1}
				className={
					isPageEditor
						? clsx(
								"min-h-0 flex-1 bg-surface-paper outline-none",
								"lg:flex lg:flex-col lg:h-[calc(100dvh-64px)] lg:min-h-0 lg:overflow-y-auto lg:scrollbar-gutter-stable lg:bg-surface-paper lg:rounded-t-2xl",
							)
						: "bg-surface-container pb-32 min-h-[calc(100dvh-64px)] outline-none lg:bg-surface-paper lg:h-[calc(100dvh-64px-84px)] lg:min-h-0 lg:overflow-y-auto lg:scrollbar-gutter-stable"
				}
				style={{ gridArea: "main" }}
			>
				{children}
			</main>
			{!isPageEditor ? <DashboardMobileDock /> : null}
		</div>
	)
}
