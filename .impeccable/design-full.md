---
name: Fulcrum
description: The Familiar Workspace — a calm, Google Workspace-native knowledge base built for fast reading and structured writing on Google Drive.
colors:
  workspace-blue: "hsl(214.2029, 82%, 51%)"
  workspace-blue-dark: "hsl(214.2029, 82%, 43%)"
  workspace-blue-light: "hsl(214.2029, 82%, 90%)"
  workspace-blue-lighter: "hsl(214.2029, 82%, 95%)"
  workspace-blue-tint: "#e8f0fe"
  star-gold: "#fbbc05"
  danger-red: "#f44336"
  danger-red-dark: "#d32f2f"
  drive-mist: "hsl(216, 56%, 98%)"
  drive-mist-mobile: "hsl(249.99998, 33%, 96%)"
  paper-white: "#ffffff"
  surface-alt: "#f1f3f4"
  search-pill: "hsl(216.92308, 42%, 94%)"
  icon-surface: "hsl(251.99998, 16%, 94%)"
  graphite-ink: "#202124"
  body-ink: "#3c4043"
  muted-ink: "hsl(240, 7%, 29%)"
  secondary-ink: "rgb(0 0 0 / 0.54)"
  disabled-ink: "rgb(0 0 0 / 0.38)"
  subtle-edge: "rgb(0 0 0 / 0.12)"
  strong-edge: "#d5d5d5"
  hover-scrim: "rgb(0 0 0 / 0.08)"
typography:
  display:
    fontFamily: 'Metropolis, Roboto, "Open Sans", ui-sans-serif, system-ui, sans-serif'
    fontSize: "3rem"
    fontWeight: 700
    lineHeight: 1.15
  headline:
    fontFamily: 'Metropolis, Roboto, "Open Sans", ui-sans-serif, system-ui, sans-serif'
    fontSize: "1.59375rem"
    fontWeight: 500
    lineHeight: 1.25
  title:
    fontFamily: 'Metropolis, Roboto, "Open Sans", ui-sans-serif, system-ui, sans-serif'
    fontSize: "1.328125rem"
    fontWeight: 500
    lineHeight: 1.3
  body:
    fontFamily: 'Metropolis, Roboto, "Open Sans", ui-sans-serif, system-ui, sans-serif'
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0.01176em"
  label:
    fontFamily: 'Metropolis, Roboto, "Open Sans", ui-sans-serif, system-ui, sans-serif'
    fontSize: "0.9296875rem"
    fontWeight: 500
    lineHeight: 1.35
  code:
    fontFamily: "Menlo, Consolas, Monaco, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  control: "0.25rem"
  md: "0.375rem"
  panel: "0.5rem"
  card: "0.75rem"
  sheet: "1rem"
  search-open: "1.5rem"
  pill: "9999px"
spacing:
  row: "2.5rem"
  header: "4rem"
  sidebar: "16rem"
  readable-max: "640px"
  wide-max: "960px"
components:
  button-primary:
    backgroundColor: "{colors.workspace-blue}"
    textColor: "{colors.paper-white}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.workspace-blue-dark}"
    textColor: "{colors.paper-white}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.workspace-blue-dark}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "40px"
  button-secondary-hover:
    backgroundColor: "{colors.workspace-blue-lighter}"
    textColor: "{colors.workspace-blue-dark}"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.muted-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "8px 16px"
  icon-button:
    backgroundColor: "transparent"
    textColor: "{colors.muted-ink}"
    rounded: "{rounded.pill}"
    size: "40px"
  icon-button-selected:
    backgroundColor: "{colors.workspace-blue-tint}"
    textColor: "{colors.workspace-blue}"
  sidebar-item:
    backgroundColor: "transparent"
    textColor: "{colors.body-ink}"
    rounded: "{rounded.pill}"
    padding: "4px 12px"
    height: "32px"
    width: "226px"
  sidebar-item-active:
    backgroundColor: "{colors.workspace-blue-tint}"
    textColor: "{colors.workspace-blue}"
  search-bar:
    backgroundColor: "{colors.search-pill}"
    textColor: "{colors.body-ink}"
    rounded: "{rounded.pill}"
    padding: "0 8px"
    height: "48px"
  input-field:
    backgroundColor: "{colors.paper-white}"
    textColor: "{colors.body-ink}"
    rounded: "{rounded.md}"
    padding: "8px 12px"
  wiki-card:
    backgroundColor: "{colors.drive-mist}"
    textColor: "{colors.body-ink}"
    rounded: "{rounded.card}"
    padding: "12px"
---

# Design System: Fulcrum

## Overview

**Creative North Star: "The Familiar Workspace"**

Fulcrum feels like the knowledge base Google Drive always should have had: calm, immediately legible, and structurally quiet so the user's documentation leads the screen. Rather than demanding a new mental model, the interface borrows the tonal restraint and spatial clarity of Google Workspace—a soft, cool-tinted workspace chrome framing a crisp white paper sheet where reading and writing happen without distraction.

The design system is refined and restrained. Interactive controls rely on soft pill silhouettes, subtle tonal fills, and a disciplined Workspace Blue accent to communicate state without visual noise. This document establishes the authenticated app (`src/tailwind.css`) as Fulcrum's primary visual standard; public marketing pages (`src/styles/public-theme.css`) extend the same clean Workspace neutral base with a dedicated luminous accent layer strictly for marketing surfaces.

Fulcrum deliberately rejects both bloated enterprise wiki chrome (dense multi-bar toolkits, heavy borders, competing widget grids) and playful consumer-app aesthetics (cartoonish stickers, decorative gradients inside the app shell, or gimmicky micro-interactions).

**Key Characteristics:**
- **Google Workspace familiarity:** Immediate recognition through tonal chrome, rounded paper sheets, and pill-shaped navigation and search.
- **Paper-first reading surface:** High-contrast white document canvas (`#ffffff`) set inside a soft cool-tinted workspace frame.
- **Refined and restrained controls:** Pill buttons, subtle hover scrims, and soft blue active tints replace heavy outlines and decorative shadows.
- **Tonal separation over lines:** Background shifts carry the primary layout hierarchy; shadows are reserved strictly for elevation and active overlays.

## Colors

A cool, neutral Workspace palette anchored by a single decisive blue accent, keeping visual chrome quiet so page content and hierarchy stay effortless to scan.

### Primary
- **Workspace Blue** (`workspace-blue`): The primary action and active-state voice—used for primary buttons, active sidebar and toolbar items, file-document icons, links, and focus accents.
- **Workspace Blue Dark** (`workspace-blue-dark`): Hover state for primary filled buttons and default ink for secondary text actions so they maintain strong contrast on light surfaces.
- **Workspace Blue Tint** (`workspace-blue-tint`): Soft wash for selected sidebar items, active icon buttons, and active toggle groups.
- **Workspace Blue Light / Lighter** (`workspace-blue-light`, `workspace-blue-lighter`): Soft focus ring halo for primary create actions and hover/active background fills for secondary buttons and editor toolbar toggles.

### Secondary
- **Star Gold** (`star-gold`): Reserved exclusively for starred/favorited page indicators.
- **Danger Red** (`danger-red`, `danger-red-dark`): Destructive confirmations, error states, and irreversible warnings.

### Neutral
- **Drive Mist** (`drive-mist` on desktop `>= 1024px`, `drive-mist-mobile` on mobile `< 1024px`): The outer workspace chrome and desktop `WikiCard` surface that frames the white reading sheet.
- **Paper White** (`paper-white`): The primary document canvas, desktop dashboard sheet, active search bar, dropdown menus, and form fields.
- **Surface Alt** (`surface-alt`) & **Search Pill** (`search-pill`): Subtle tonal fills for icon button hovers, editor toolbar hover states, and the idle global search bar.
- **Icon Surface** (`icon-surface`): Soft rounded badge background behind mobile file-list document icons.
- **Graphite Ink** (`graphite-ink`) & **Body Ink** (`body-ink`): Primary heading ink and default UI/body text.
- **Muted Ink** (`muted-ink`), **Secondary Ink** (`secondary-ink`), & **Disabled Ink** (`disabled-ink`): Progressive neutral ink ramp for dashboard headings, table headers, toolbar icons, placeholders, and disabled controls.
- **Subtle Edge** (`subtle-edge`), **Strong Edge** (`strong-edge`), & **Hover Scrim** (`hover-scrim`): Hairline dividers, form input borders, active search outlines, and translucent row/button hover washes.

*(Note: Public marketing pages under `.pub-theme` share the Workspace neutral base and `#1a73e8` blue, and layer an optional luminous spectrum strictly for marketing hero/showcase graphics—never inside the authenticated app.)*

### Named Rules
**The One Blue Voice Rule.** Workspace Blue is the sole interactive brand accent in the app. Use it to signal primary actions and current selection—never as decorative fill on static containers.

**The Quiet Chrome Rule.** Keep sidebar, header, and toolbar surfaces on Drive Mist and neutral inks so the Paper White document sheet and user content always carry the highest contrast.

## Typography

**Display Font:** Metropolis (with Roboto, "Open Sans", ui-sans-serif, system-ui, sans-serif fallback)
**Body Font:** Metropolis (with Roboto, "Open Sans", ui-sans-serif, system-ui, sans-serif fallback)
**Label/Mono Font:** Menlo (with Consolas, Monaco, monospace fallback)

**Character:** Geometric, open, and warmly technical. Self-hosted Metropolis (`400`, `500`, `600`, `700`) gives Fulcrum a clean Google-adjacent clarity at a slightly generous `17px` base unit (`--text-unit: 1.0625rem`) tuned for comfortable long-form reading.

### Hierarchy
- **Display** (700, `48px` / `3rem`, `1.15` line-height): Public marketing hero headlines only.
- **Headline** (500, `~25.5px` / `1.59375rem`, `1.25` line-height): Authenticated dashboard view headings (`Home`, `Starred`, `Archive`, `Search`) rendered in Muted Ink.
- **Title** (500, `~21.25px` / `1.328125rem`, `1.3` line-height): Page header breadcrumbs, editable page title (`FlexInput`), and modal titles (`18px–21px`).
- **Body** (400, `17px` / `1.0625rem`, `1.5` line-height, `0.2px` tracking): Default app copy and long-form wiki reading prose (`prose-stone`, constrained to `640px` readable width by default).
- **Label** (500, `~14.875px` / `0.9296875rem`, `1.35` line-height): Buttons, navigation tabs, dropdown menu items, tooltips, and desktop file-list tables. Compact metadata and mobile bottom navigation step down to `~12.75px` (`text-xs`).
- **Code** (400, `14px` / `0.875rem`, `1.5` line-height): Editor code blocks, inline code (`94%`), and Mermaid diagram source.

### Named Rules
**The Reading-First Scale Rule.** Preserve the `17px` base unit and comfortable prose line length (`640px` readable / `960px` wide) in the page view; never compress document copy down to dense `13px` admin-table sizing.

## Layout

Fulcrum uses a two-mode responsive workspace shell switching cleanly at `1024px` (`lg:`):

- **Desktop (`>= 1024px`):** A viewport-locked CSS Grid (`256px` fixed left sidebar + fluid main column; `64px` top navigation row + auto headline row + `1fr` scrollable content area). The outer frame sits on Drive Mist, while the main dashboard or editor canvas rises as a single Paper White sheet with `16px` top corner rounding (`rounded-t-2xl`).
- **Mobile (`< 1024px`):** A single-column vertical flow (`min-h-dvh`) with a `64px` top header, slide-over sidebar drawer (`calc(100vw - 56px)`), fixed bottom navigation dock, and a scroll-hiding primary create FAB (`80px × 80px`, `20px` from right edge).
- **Editor Reading Widths:** Pages support three explicit reading measures—readable (`640px` default), wide (`960px`), and full-width—with `32px 20px` content padding and a `30vh` bottom scroll cushion so the active typing line never hits the viewport bottom.
- **Spacing Rhythm:** Built on a `4px`/`8px` grid anchored by semantic layout dimensions: `40px` row height (`--spacing-row`), `56px` page sub-header, `64px` app header, and `256px` sidebar (`226px` pill navigation items with `16px` per tree nesting level). Public pages cap content at `1200px` (`75rem`).

## Elevation & Depth

Fulcrum is **tonal-layered at rest, with functional shadows on interaction**. Static layout regions (sidebar, top header, dashboard canvas, wiki cards) never use drop shadows; they separate cleanly through tonal shifts between Drive Mist, Search Pill, Surface Alt, and Paper White. Shadows appear exclusively when an element floats above the canvas to demand attention or capture transient interaction—such as the primary "New" button, mobile FAB, expanded search dropdown, menus, popovers, hints, and modal dialogs.

### Shadow Vocabulary
- **Focus Ring** (`box-shadow: 0 0 0 2px rgb(66 133 244 / 0.35)`): Keyboard focus indicator on buttons, icon buttons, inputs, cards, and list rows. Primary create actions use a `4px` Workspace Blue Light ring.
- **Interactive Lift** (`shadow-md` at 50% opacity): Desktop "New" create button, active expanded desktop search bar and autocomplete dropdown, and fixed public header.
- **Floating Surface** (`shadow-lg` at 30% opacity): Modal dialogs (`DialogModal`), dropdown menus (`ButtonMenu`), editor toolbar menus, onboarding `Hint` popovers, and the mobile create FAB.
- **Legacy Modal Elevation** (`0 1px 2px 0 rgba(60, 64, 67, 0.3), 0 2px 6px 2px rgba(60, 64, 67, 0.15)`): Retained on legacy `react-modal` dialogs until migrated to `DialogModal`.

### Named Rules
**The Tonal-At-Rest Rule.** Never add drop shadows to static cards, sidebars, or document containers. Use Drive Mist vs. Paper White tonal contrast at rest; reserve shadows strictly for floating overlays and primary create triggers.

## Shapes

Fulcrum's form language pairs **soft, approachable pills for interactive controls** with **generously rounded sheets for major surfaces**:

- **Full Pill (`9999px`):** Primary and secondary buttons, icon buttons, sidebar tree items, idle search bar, desktop editor toolbar container, status chips, and active dock indicators.
- **Sheet & Hero Surfaces (`16px`–`24px`):** Main desktop Paper White sheet (`16px` top corners), desktop "New" button and mobile FAB (`16px`), mobile file icon containers (`16px`), and expanded desktop search + autocomplete shell (`24px` outer corners).
- **Cards & Panels (`8px`–`12px`):** Desktop `WikiCard` (`12px`), `DialogModal`, `Hint` popovers, breadcrumb `LinkButton`, mobile cards, and collapsible editor blocks (`8px`). Dropdown menus and form inputs sit slightly crisper at `6px`.
- **Utility Controls (`2px`–`4px`):** Quiet text buttons (`4px`), desktop editor toolbar toggles (`2px`–`4px`), tooltips (`2px`), and inline Drive link chips (`3px`).

## Components

Refined and restrained: controls stay visually quiet at rest and deliver crisp, immediate tonal feedback on hover, focus, and selection.

### Buttons
- **Shape:** Full pill (`9999px`) for primary and secondary actions; softly squared (`4px`) for quiet utility actions. All buttons share `40px` minimum height (quiet uses `8px 16px` padding), `200ms` color/background/transform transitions, and subtle `scale(0.98)` press feedback.
- **Primary:** Workspace Blue fill with Paper White `15px` (`text-sm`) medium text, `16px` horizontal padding. Darkens to Workspace Blue Dark on hover; `50%` opacity when disabled.
- **Secondary:** Transparent background with Workspace Blue Dark text; washes to Workspace Blue Lighter on hover.
- **Quiet:** Transparent background with Muted Ink text; washes to Hover Scrim (`rgba(0, 0, 0, 0.08)`) on hover.
- **Icon Button:** `40px × 40px` full circle, transparent at rest with Muted Ink icon; Surface Alt background on hover; Workspace Blue Tint fill with Workspace Blue icon when selected.

### Cards / Containers
- **Corner Style:** Generously rounded (`12px` on desktop `WikiCard`, `8px` on mobile).
- **Background:** Drive Mist on desktop (sitting on the Paper White sheet); Paper White on mobile (sitting on the Drive Mist canvas).
- **Shadow Strategy:** Flat at rest (follows The Tonal-At-Rest Rule); keyboard focus uses the standard Focus Ring.
- **Internal Padding:** Compact `12px` padding with a clean two-line title (`15px` medium on desktop) and metadata subtitle (`13px` muted).

### Inputs / Fields
- **Global Search:** `48px` tall pill (`max-width: 832px`) on Search Pill background at rest. When active on desktop, morphs into a Paper White `24px`-rounded top shell with a `1px` Strong Edge border and `shadow-md`, seamlessly joined to its autocomplete dropdown.
- **Form Inputs:** Paper White fill, `1px` Strong Edge border, `6px` radius, `8px 12px` padding, Body Ink text, and Focus Ring on keyboard focus.
- **Inline Page Title (`FlexInput`):** Content-sized borderless input that reveals a subtle `1px` Strong Edge outline only on hover/focus so reading view stays clean.

### Navigation
- **Desktop Sidebar:** `256px` column on Drive Mist containing `226px × 32px` pill items (`SidebarItem` and `WikiTreeItemContent`) with `16px` per nesting level. Idle items use Body Ink on transparent background; hover applies `4%` black tint; active items fill with Workspace Blue Tint and Workspace Blue text; drag-and-drop moves show an inset `2px` Workspace Blue ring.
- **Mobile Dock:** Fixed bottom bar with compact icon + `13px` medium label pairs and a pill active indicator.
- **Breadcrumbs:** Horizontal trail of `LinkButton` items (`8px` radius, `1.2rem`) matching Icon Button hover and focus states.

### Modals, Menus & Tooltips
- **DialogModal:** Centered on a `50%` black backdrop (`z-1000`), Drive Mist panel with `8px` radius, `shadow-lg`, `16px–24px` padding, and Graphite Ink medium title (`18px–21px`).
- **ButtonMenu:** Paper White popover (`min-width: 150px`, `6px` radius, `1px` Subtle Edge border, `shadow-lg`). Items use `8px 12px` padding, Hover Scrim on hover/focus, and Workspace Blue label + checkmark when active.
- **Tooltip:** Compact dark neutral (`#616161` at `90%` opacity), `2px` radius, white `15px` medium label, no shadow, `500ms` delay.

### Editor Toolbar & Inline Chips
- **Toolbar:** Sticky pill bar (`9999px` radius) on Drive Mist inside the Paper White editor on desktop; full-bleed scrollable strip on mobile. Formatting toggles (`24px` desktop / `36px` mobile) highlight with Workspace Blue Lighter fill and Workspace Blue icon when active.
- **Inline Drive Link Chips:** Compact `3px`-rounded chips with subtle Material-style hairline shadow for embedded Google Drive references.

## Do's and Don'ts

### Do:
- **Do** separate major workspace regions using Drive Mist (`hsl(216, 56%, 98%)`) against Paper White (`#ffffff`) rather than heavy borders or drop shadows.
- **Do** use Workspace Blue (`hsl(214.2029, 82%, 51%)`) and Workspace Blue Tint (`#e8f0fe`) consistently for primary actions and active selection states.
- **Do** keep buttons, sidebar items, search bars, and desktop toolbars in their established pill (`9999px`) silhouettes.
- **Do** preserve keyboard focus visibility using the `2px` blue Focus Ring (`0 0 0 2px rgb(66 133 244 / 0.35)`) on all interactive controls.
- **Do** use React Aria primitives (`DialogModal`, `Button`, `ButtonMenu`, `Tooltip`) for new interactive UI rather than adding new `react-modal` or legacy SCSS components.

### Don't:
- **Don't** add drop shadows to static cards, sidebars, or document sheets—shadows are strictly for floating overlays, active search, and primary create triggers.
- **Don't** introduce the Public marketing theme's luminous aurora glows or dark purple/cyan gradients into the authenticated app shell.
- **Don't** crowd the editor or dashboard with extra chrome, secondary accent hues, or dense enterprise widget grids that compete with reading.
- **Don't** shrink document reading copy below the `17px` base unit or drop the `640px`/`960px` reading-width constraints.
- **Don't** mix hard-coded legacy hex colors (`#4285f4`, `#eee`) into new Tailwind v4 components when `@theme` tokens (`accent`, `icon-blue`, `surface-hover`, `edge`) already exist.
