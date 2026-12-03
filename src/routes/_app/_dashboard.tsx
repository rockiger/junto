import { createFileRoute, Outlet } from "@tanstack/react-router";

/**
 * Dashboard route group wrapper; the persistent header/sidebar shell lives in `/_app`.
 */
export const Route = createFileRoute("/_app/_dashboard")({
	component: DashboardRouteOutlet,
});

function DashboardRouteOutlet() {
	return <Outlet />;
}
