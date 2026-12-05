/**
 * Default Markdown content seeded into every new wiki's overview page.
 *
 * What: Provides a concise quickstart guide covering Google Drive storage,
 * an interactive first-steps checklist, supported editor blocks, and verified
 * keyboard shortcuts.
 * Why: Brand-new users land on this page when opening My Wiki or creating a
 * new wiki; keeping it accurate, practical, and interactive helps them reach
 * their first edit and discover MCP/AI setup without friction.
 * How: Authored directly in Fulcrum's GFM-compatible Markdown dialect so
 * Lexical imports and exports it byte-idempotently (including trailing newline).
 */
export const OVERVIEW_VALUE = `# Welcome to your wiki

Every page in Fulcrum Wiki is a plain \`.md\` file stored in your own Google Drive inside the \`Fulcrum Documents\` folder. Fulcrum stores no copies of your pages on its servers, so you can back up or edit your files with any Markdown tool.

## First steps

- [ ] Press \`e\` (or click the pencil icon) to edit this page, then type \`/\` to open the block menu.
- [ ] Create a subpage by pressing \`c\` or clicking \`+ New\` in the sidebar.
- [ ] Click Connect AI in the top bar (or open the Connect AI tab in Help) to link Claude, ChatGPT, or Cursor via MCP.
- [ ] Open \`Fulcrum Documents\` in Google Drive to see your pages stored as \`.md\` files.

## What you can put on a page

Type \`/\` while editing to insert headings, tables, checklists, code blocks, collapsible sections, multi-column layouts, Excalidraw drawings, images, or embeds from YouTube, Figma, Loom, Vimeo, X, Instagram, and CodePen.

You can also type Markdown directly (like \`# \` for headings, \`- \` for bullets, \`> \` for quotes, or a \`mermaid\` code block for diagrams) and use the toolbar to link Google Drive files, drag in images, or highlight text.

To create another wiki, go to Home and click \`+ New\`, or create a Fulcrum Wiki directly inside a Google Drive folder.

## Keyboard shortcuts

| Action | Shortcut |
| --- | --- |
| Edit current page | e |
| Save and close editor | Ctrl+Enter / ⌘+Enter or Escape |
| Create subpage (or new wiki on Home) | c |
| Open search | / or Ctrl+P / ⌘+P |
| Star or unstar page | f |
| Rename page | r |
| Open help | ? |
| Headings 1 to 6 | Ctrl+Alt+[1-6] / ⌘+Alt+[1-6] |
| Bold, italic, underline | Ctrl+B, Ctrl+I, Ctrl+U (⌘ on Mac) |
| Strikethrough | Ctrl+Shift+X / ⌘+Shift+X |
| Inline code | Ctrl+E / ⌘+E |
| Insert link | Ctrl+K / ⌘+K |
| Numbered list | Ctrl+Shift+7 / ⌘+Shift+7 |
| Bulleted list | Ctrl+Shift+8 / ⌘+Shift+8 |
| Quote | Ctrl+Shift+9 / ⌘+Shift+9 |
| Code block | Ctrl+Shift+0 / ⌘+Shift+0 |
`;
