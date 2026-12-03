# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Individuals (personal Drive):** Users organizing personal notes, projects, and reference knowledge in their own Google Drive ("My Wiki").
- **Teams (Google Workspace Shared Drives):** Small to mid-sized teams collaborating on shared documentation, onboarding guides, processes, and internal memos directly on Google Workspace Shared Drives.

Both audiences are served equally.

## Product Purpose

Fulcrum (`Fulcrum.wiki`) is a Confluence and Notion alternative built directly on Google Drive. It bridges the gap between Google Keep (too simplistic for structured documentation) and Google Docs (built for writing individual files, cumbersome for organizing hierarchies and fast reading/lookup).

Success means individuals and Google Workspace teams can create, organize, and look up structured knowledge quickly without adopting or paying to migrate into a separate SaaS storage silo.

## Positioning

A commercial, zero-server wiki for Google Drive and Google Workspace (Freemium / Paid model planned). Unlike standalone SaaS wikis such as Confluence or Notion, Fulcrum stores nothing on its own servers: every wiki and page lives directly in the user's personal Google Drive or Google Workspace Shared Drives, preserving existing ownership, permissions, and Workspace integration.

## Operating Context

- **Runtime:** Client-side web SPA authenticated with Google OAuth, communicating directly with the Google Drive API and using local client-side caching (IndexedDB via Dexie).
- **Public surfaces:** Landing page (`/`), FAQ (`/faq`), Privacy Policy (`/privacy-policy`), Terms of Service (`/terms-of-service`).
- **Google Drive integration:** Entry point at `/drive` for creating and opening wikis directly from Google Drive ("New → More → Fulcrum Wiki").
- **App workspace:** Dashboard views (`/home`, `/new`, `/search`, `/starred`, `/shared-with-me`, `/archive`) and hierarchical page view/editor (`/page/$id`).
- **Authoring capabilities:** Rich-text editing (Lexical) with tables, code blocks, Markdown, links, Mermaid diagrams, and Excalidraw sketches, plus linking to other Google Workspace files.

## Capabilities and Constraints

- **Zero-server architecture (binding):** All wiki content stays on Google Drive; no user documents are stored on Fulcrum servers.
- **Google Workspace / Drive boundaries:** Shared wikis rely on Google Workspace Shared Drives. Some file-management operations (such as permanent deletion, moving pages across folders, or renaming wikis) currently involve Google Drive workarounds or are documented in the FAQ as known limitations.
- **Existing codebase:** React 19 + Vite SPA (`package.json` internal name `junto`), TanStack Router, TanStack Query, Zustand, React Aria Components, Lexical, Tailwind CSS v4 + SCSS.
- **Explicitly undecided:** Commercial packaging, Freemium limits, and Paid pricing tiers are planned but not yet defined.

## Brand Commitments

- **Product name:** Fulcrum (`Fulcrum.wiki`). Internal repo name `junto` and legacy "Tablao" mentions in `TermsOfService.jsx` are not part of the brand identity.
- **Google Workspace familiarity (binding):** Maintain a familiar Google Workspace look, feel, and interaction model so Drive users are productive immediately.
- **Existing assets:** App icons/logo at `public/logo.png` and `public/favicon.ico`.

## Evidence on Hand

- Product help and legal pages in `src/components/help/fulcrum-faq.jsx`, `src/components/staticPages/PrivacyPolicy.jsx`, and `src/components/staticPages/TermsOfService.jsx` (GDPR controller in Germany, `privacy@fulcrum.wiki`).
- Help screenshots at `src/components/help/CreateNewWiki1.png` and `src/components/help/CreateNewWiki2.png`.
- **Absences (do not fabricate):** No confirmed customer testimonials, case studies, press quotes, user counts, benchmarks, or published pricing tiers are on hand.

## Product Principles

1. **Google Drive is the single source of truth:** Never introduce a competing SaaS data silo; respect Drive's ownership, folders, and sharing model.
2. **Built for reading and lookup, not just writing:** Fast navigation, clear page hierarchy, and instant search are as important as rich editing.
3. **Familiar to Google Workspace users:** Honor Google Workspace conventions and mental models so teams are productive immediately.
4. **Structured for teams, lightweight for individuals:** Serve personal "My Wiki" setups and collaborative Shared Drive wikis equally well.
5. **Transparent about platform constraints:** Communicate Google Drive and Workspace limits honestly while progressively removing workflow friction.
