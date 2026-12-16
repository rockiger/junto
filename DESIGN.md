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

<!-- impeccable:design-map -->
Name: Fulcrum
Colors: primary: workspace-blue hsl(214.2029, 82%, 51%); secondary: star-gold #fbbc05; neutral: drive-mist hsl(216, 56%, 98%); primary: workspace-blue-dark hsl(214.2029, 82%, 43%) (+18 more in the sidecar)
Fonts: Metropolis (display, headline, title, body, label); Menlo (code)
Spacing: row 2.5rem, header 4rem, sidebar 16rem, readable-max 640px, wide-max 960px
Radius: control 0.25rem, md 0.375rem, panel 0.5rem, card 0.75rem, sheet 1rem, search-open 1.5rem, pill 9999px
North Star: "The Familiar Workspace"
Rules:
- The One Blue Voice Rule. Workspace Blue is the sole interactive brand accent in the app.
- The Quiet Chrome Rule. Keep sidebar, header, and toolbar surfaces on Drive Mist and neutral inks so the Paper White document sheet and user content always carry the highest contrast.
- The Reading-First Scale Rule. Preserve the `17px` base unit and comfortable prose line length (`640px` readable / `960px` wide) in the page view; never compress document copy down to dense `13px` admin-table sizing.
- The Tonal-At-Rest Rule. Never add drop shadows to static cards, sidebars, or document containers.
Elevation:
- Focus Ring: 0 0 0 2px rgb(66 133 244 / 0.35)
- Interactive Lift: shadow-md
- Floating Surface: shadow-lg
- Legacy Modal Elevation: 0 1px 2px 0 rgba(60, 64, 67, 0.3), 0 2px 6px 2px rgba(60, 64, 67, 0.15)
Don't:
- Don't add drop shadows to static cards, sidebars, or document sheets—shadows are strictly for floating overlays, active search, and primary create triggers.
- Don't introduce the Public marketing theme's luminous aurora glows or dark purple/cyan gradients into the authenticated app shell.
- Don't crowd the editor or dashboard with extra chrome, secondary accent hues, or dense enterprise widget grids that compete with reading.
- Don't shrink document reading copy below the `17px` base unit or drop the `640px`/`960px` reading-width constraints.
- Don't mix hard-coded legacy hex colors (`#4285f4`, `#eee`) into new Tailwind v4 components when `@theme` tokens (`accent`, `icon-blue`, `surface-hover`, `edge`) already exist.
Do:
- Do separate major workspace regions using Drive Mist (`hsl(216, 56%, 98%)`) against Paper White (`#ffffff`) rather than heavy borders or drop shadows.
- (+4 more)
Map: src/tailwind.css
Map: src/styles/public-theme.css
Full: .impeccable/design-full.md (read a section when you need its detail)
