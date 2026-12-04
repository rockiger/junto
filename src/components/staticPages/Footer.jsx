import { Link } from "@tanstack/react-router";
import clsx from "clsx";

import "./footer-link.scss";

export const Footer = () => {
	return (
		<section className="footer">
			<div className="footer__logo">
				<strong>
					<FooterLink to="/">© Fulcrum</FooterLink>
				</strong>
			</div>
			<div>
				<FooterLink to="/faq">FAQ</FooterLink>
				<FooterLink to="mailto:rockiger@gmail.com" title="Contact support">
					Support
				</FooterLink>
				<FooterLink to="/privacy-policy">Privacy</FooterLink>
				<FooterLink to="/terms-of-service">Terms of Service</FooterLink>
			</div>
		</section>
	);
};

/**
 * Navigation link for public footer and header routes.
 *
 * What: Uses TanStack Router `<Link>` for internal paths and `<a>` for external URLs.
 * Why: Prevents full-page reloads and Google API re-initialization when moving
 * between `/`, `/faq`, `/privacy-policy`, and `/terms-of-service`.
 * How: Checks whether `to` starts with `"/"` and renders `<Link>` accordingly.
 */
export const FooterLink = ({ children, title, to, className = "" }) => {
	const linkClass = clsx("footer__link col", className);
	if (typeof to === "string" && to.startsWith("/")) {
		return (
			<Link className={linkClass} title={title} to={to}>
				{children}
			</Link>
		);
	}
	return (
		<a className={linkClass} href={to} title={title}>
			{children}
		</a>
	);
};
