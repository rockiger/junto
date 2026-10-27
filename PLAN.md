- [x] Move to tanstack start
- [x] Update React to 19
- [x] Make mobile views working again
  -- [x] Home
  -- [x] Starred
  --- [x] Filter Starred files
  -- [x] Shared
  --- [x] Repair placeholder of SharedWithMe
  --- [x] Filter SharedWithMe files
  -- [x] Archive
  -- [x] Search
  -- [x] Page-View
  -- [x] Page-Edit

---

- [x] Make desktop views working again
  -- [x] Layout to show Sidebar and Main content
  -- [x] Sidebar breakpoints
  -- [x] Home (Add Menu button)
  -- [x] Search
  --- [x] Search Autocomplete
  --- [x] Results for search (Check if results are correct)
  -- [x] Starred
  -- [x] Shared
  -- [x] Archive
  -- [x] Page-View
  --- [x] Releod-Site warning
  -- [x] Page-Edit
  -- [x] FAQ repaired
  -- [x] Static pages
  -- [x] Front page

---

- [x] Add react-compiler
- [x] Deploy to Hostinger

---

---

- [x] Make webfonts for Metropolis
- [x] Optimize sidebar-wikitree behavior
  -- [x] Migrate to TypeScript
  -- [x] Migrate to TailwindCSS
  -- [x] Open leaf when page is opened
  -- [x] Fix sidebar overflow
  -- [x] Convert to react-aria components
- [x] Fix gapi errors
- [x] Migrate to Lexical
  -- [x] Store wiki pages as Markdown (.md, text/markdown)
  -- [x] Replace Slate editor with React-Lexical (toolbar, tables, images, checklists, code highlighting)
  -- [x] List .md wiki files from Google Drive (tree, search, breadcrumbs)
  -- [x] Create new pages as .md in Google Drive
  -- [x] Round-trip safety: md -> Lexical -> md is byte-idempotent (bun test scripts/)
- [x] Convert .gwiki files to .md to use legacy files (automatic in-app batch migration after sign-in)
- [x] Optimize login time (reverse changes or improve new solution)
- [x] Reload-Site warning
- [x] Remove MUI and use React-Aria components
- [x] Update React to 19
  -- [x] Update React itself to 19
  -- [x] Replace react-use-dimensions
  -- [x] Vorschlagsliste funktioniert die Verlinkung nicht
- [x] Update token for saving
- [x] Add editor features
  -- [x] Multi column layout
  -- [x] Block Drag & Drop
  -- [x] Block Menü/Slash menüs
  -- [x] Drag & Drop for Checklist items
  -- [x] Cursor bei Image nodes
  -- [x] Layout-Weite
  -- [x] Excalidraw

---

- [x] Update the front page
  -- [x] Update the Style
  -- [x] Add a KI-Section, that the content is especially easier für jede KI zu verstehen weil es Markdown files sind.
  -- [x] Update screenshots
- [x] Add basic tracking. Google Analytics or similar. (https://developers.google.com/workspace/marketplace/use-analytics)
- [x] Linkes padding in Moblie View raus, damit der Content zentriert ist
- [x] View height when editing on mobile
- [x] Update page on refocus, to have a kind of real-time update. Maybe diff things to not loose content if editing
- [x] Update the Workspace extension entry

---

- [x] Check if Analytics is working
- [x] Add secondary button for Mailing-List signin
- [x] Page updated - Popup pops up on every refocus
- [x] Code-Block fängt den Cursor nach unten, da man mit Enter nicht auf eine neue Zeile kommt. Am Anfang kann man mit dem Cursor auch nicht nach oben, erst wenn man von der ersten Spalte nach rechts geht.
- [x] Außerdem hat der Code-Block unnötigerweise noch Anführungszeichen vor dem ersten und letzten Zeichen
- [x] Beim Schließen eines inlines-Code-Blocks, bleibt der optisch innerhalb des Code-Blocks, ein neues Zeichen wird aber richtig außerhalb des Code-Blocks eingefügt.
- [x] Several content widths instead of 2 full, wide, readable columns
- [x] Width of tables full, wide, narrow
- [x] Support for flowcharts
- [x] Silent Reload-Page on focus as simple sync.

---

~~ - [] Create free pdf how to use karpathy method (AI-Wiki guide) ~~
- [ ] evtl. noch Google Markdown Format integrieren
- [ ] Improve the new button to create a new page and a new wiki
- [ ] Reactivate the hints
- [ ] Speicherung und Verschieben innerhalb der Layout. Checkliste ist komplett weg.
  ~~ - [] Maintain Linux Google Drive Client ~~

---

- [] Integrate Google Tasks to the app, that tasks can be integrated into pages. Similar how Confluence integrates jira tasks.

---

- [] Add more editor features
  -- [] Farben
  -- [] Collapsible container
  -- [] Tweet, Youtube, Figma embeds
  -- [] Highlight text
  -- [] Umsetzen
- [] Repair Hints
- [] Repair Tests

---

- [x] Remove Reactn
- [x] Deploy to Hostinger
- [] Read Hints to guide users
- [] Background color of Front-page
- [] Star a file in the file list
- [] Performance
  -- [] Remove json->md Migrator
  -- [x] Evaluate if TanStack Query is a good fit for data fetching and caching or we stick to Router caching
  -- [] Remove sass
  -- [] Use route loaders to prefetch data
  -- [] Prerender static pages
- [] Repair Storybook
- [] Create design system for the app (see Design System book)
- [] Scopes optional machen
