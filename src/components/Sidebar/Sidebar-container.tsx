import SidebarRenderer from "./Sidebar-component";

/**
 * Renders the sidebar navigation shell.
 *
 * What: Thin entry component forwarding straight to `SidebarRenderer`.
 * Why: Removes an unused `useLocation()` subscription and dead `onClickNewButton`
 * handler that previously caused unnecessary Sidebar container re-renders on
 * every route change.
 * How: Renders `<SidebarRenderer />` directly.
 */
function SidebarWithRouter() {
	return <SidebarRenderer />;
}

export default SidebarWithRouter;
