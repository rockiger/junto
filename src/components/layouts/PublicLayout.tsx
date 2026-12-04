import { Link, Outlet } from "@tanstack/react-router";
import Footer from "components/app/footer";
import GoogleLogin from "components/googleLogin.tsx";
import { FooterLink } from "components/staticPages/Footer";
import { useGoogleAuth } from "lib/googleAuth";
import { lazy, Suspense } from "react";
import logo from "static/logo_48.svg";

const LazyAuthenticatedHeader = lazy(
	() => import("./AuthenticatedPublicHeader"),
);

/**
 * Marketing / guest shell: lightweight public header for signed-out visitors
 * and lazy-loaded authenticated header when signed-in users open public pages.
 *
 * What: Renders the fixed top bar, `<Outlet />`, and `<Footer />`.
 * Why: Keeps authenticated app chrome (`Search`, `ConnectAI`, `Help`,
 * `useFileTree`, `lodash`) out of the logged-out landing page bundle while
 * preserving the full header for signed-in visitors on `/faq` or legal pages.
 * How: Renders `FAQ` + `GoogleLogin` directly when signed out and mounts
 * `LazyAuthenticatedHeader` inside `Suspense` only when `isSignedIn` is true.
 */
export default function PublicLayout() {
	const { isSignedIn } = useGoogleAuth();

	return (
		<div className="pub-theme overflow-x-clip">
			<header className="bg-surface-paper fixed flex h-header items-center shadow-md top-0 w-full z-10">
				<Link
					id="logo"
					className="flex h-full items-center gap-2 pl-6 text-fg-default no-underline"
					style={{ gridArea: "logo" }}
					to={"/"}
				>
					<img
						className="block size-8 shrink-0 md:size-10"
						src={logo}
						alt="App logo"
					/>
					<div className="font-semibold leading-none pt-1">Fulcrum Wiki</div>
				</Link>
				<div className="min-w-0 flex-1">
					{isSignedIn ? (
						<Suspense fallback={null}>
							<LazyAuthenticatedHeader />
						</Suspense>
					) : (
						<div className="px-2 lg:pl-0" style={{ gridArea: "navigation" }}>
							<div className="navbar flex h-header w-full">
								<div className="flex flex-1 items-center" />
								<div className="flex items-center gap-2 pl-2 md:pr-4">
									<FooterLink to="/faq" title="Fulcrum FAQ">
										FAQ
									</FooterLink>
									<GoogleLogin buttonText="Sign in" />
								</div>
							</div>
						</div>
					)}
				</div>
			</header>
			<div className="min-h-[calc(100dvh)] pt-16">
				<Outlet />
			</div>
			<Footer />
		</div>
	);
}
