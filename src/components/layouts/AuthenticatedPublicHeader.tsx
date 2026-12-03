/**
 * Lazy-only boundary for mounting the authenticated `Header` inside
 * `PublicLayout` when a signed-in user visits a public route (e.g. `/faq`).
 *
 * Why: Importing this module exclusively via `React.lazy` avoids Vite's
 * `[INEFFECTIVE_DYNAMIC_IMPORT]` warning while keeping `Header` (and `Search`,
 * `ConnectAI`, `Help`) out of the logged-out landing page bundle.
 */
export { default } from "components/app/header";
