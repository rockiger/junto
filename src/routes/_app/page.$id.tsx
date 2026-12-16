import { createFileRoute } from "@tanstack/react-router";
import Page from "components/Page";
import { triggerPageContentPrefetch } from "lib/pageContentStore";
import { useAppStore } from "store/app-store";

export const Route = createFileRoute("/_app/page/$id")({
	loader: ({ params, context }) => {
		if (context.auth.isSignedIn && context.auth.isReady) {
			triggerPageContentPrefetch(params.id);
		}
	},
	component: PageRoute,
});

function PageRoute() {
	const isCreatingNewFile = useAppStore((s) => s.isCreatingNewFile);
	const setGoToNewFile = (goToNewFile: boolean) =>
		useAppStore.setState({ goToNewFile });

	return (
		<Page
			isCreatingNewFile={isCreatingNewFile}
			setGoToNewFile={setGoToNewFile}
		/>
	);
}
