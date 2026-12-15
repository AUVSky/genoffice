# The Markdown editor

The Markdown editor opens .md / .markdown and .json, straight into source view, with a source + rendered-preview experience. A .txt opens in its own **Text** editor tab.

- **Open**: from the start screen or File ▸ Open.
- **Edit**: plain-text editing; GFM extensions (tables, task lists, strikethrough, autolinks) render in the preview.
- **Preview**: live; relative assets like images resolve next to the document.
- **Saving**: byte-faithful — BOM, CRLF and the presence of a trailing newline are preserved; an unmodified save does not rewrite the file.
- **Find & replace**: ctrl+F searches the source; Replace All writes back.
- **.txt Text tab**: spaces, tabs and a BOM are visible, while line ends stay free of LF/CRLF labels; the toolbar carries Find, Go to Line, Word Wrap and Show Whitespace, and the status bar reports Ln/Col, line endings and encoding. Selected text paints a solid blue highlight with white ink in both light and dark themes.
- **Multiple cursors and columns**: Ctrl/Cmd-click adds a cursor, Alt-drag makes a rectangular column selection; Cmd/Ctrl+D selects the next occurrence, Cmd/Ctrl+Shift+L selects every occurrence, and Esc collapses the cursors.
- **Minimap**: a scaled overview on the right edge; click or drag it to jump. It can be turned off in Settings.
- **Command palette**: Cmd/Ctrl+Shift+P opens it; type to filter and press Enter to run a command (find, line operations, multi-cursor, font size and more).
- **Text menu**: convert between UTF-8 / UTF-8 BOM / UTF-16 LE / UTF-16 BE / GB18030 / Big5 / Shift-JIS / Windows-1252 / ISO-8859-1, or reopen the file with another encoding; switch line endings between LF / CRLF / CR; Convert holds indentation, case, trailing whitespace, sorting and de-duplication, and Lines holds duplicate, delete and move up/down.
- **Editor settings**: **Text Settings** on the right of the toolbar controls font, size, line height, font ligatures, tab width, indentation, line numbers, active-line highlight, bracket auto-close, bracket matching, selection-match highlight, word wrap, whitespace, minimap and its width, trailing-whitespace highlight, scroll range and the status bar; changes apply immediately and are remembered. Cmd/Ctrl + − / + also steps the font size, Cmd/Ctrl+0 resets it, and the status bar shows the current size.

## The toolbar

One row of buttons above the editor (hover for tooltips):

![The Markdown toolbar](img/md-toolbar.png)

- **File & history**: Save, Save As, Undo, Redo, Find; the **AutoSave** toggle on the right writes changes to disk on a timer.
- **Paragraph style** (dropdown): switch between body text and heading levels.
- **Inline formatting**: **bold**, _italic_, ~~strikethrough~~, `inline code`, link.
- **Lists**: bullet, numbered, task list.
- **Insert**: table, image, horizontal rule.
- **Properties**: insert or jump to the YAML front matter block at the top of the file.
- **Outline**: jump by heading hierarchy.

Three quick examples:

- **Heading**: put the cursor on the line ▸ paragraph-style dropdown ▸ "Heading 1".
- **Table**: click **Insert table** ▸ drag the row/column count ▸ type into the cells; the preview renders it immediately.
- **Task list**: select a few lines ▸ click **Task list** ▸ each line becomes `- [ ]`, rendered as checkboxes in the preview.

## Diagram blocks

mermaid and wavedrom fences render as diagrams. Hover the block and use **Export image** in its bar to save the current diagram as PNG or SVG.

## Exporting

File menu, all local and all asking where to put the result:

- **Export as Word…** and **Export as PDF…** write a real .docx or .pdf.
- **Export as Images…** writes a PNG per content element into a directory you pick.
- **Convert and Open in Docs** converts to .docx and opens it in the built-in Docs tab here in the app — it is not a hand-off to anything in the cloud, and the converted copy lives in a cache folder that is cleaned up after about a week.

## Source view

The ribbon carries a **Source** toggle (localized with the app). Turn it on and the editor is replaced by the raw Markdown: exactly the text a save writes, nothing prettified, nothing normalised underneath you.

- **Editing is byte-faithful.** A save from source view produces the same bytes a save from the editor does — BOM, CRLF and the presence of a trailing newline all survive.
- **It is the same document.** Toggle back and forth freely; the source is the editor's own text, not a copy that has to be merged.
- **The formatting toolbar is unavailable** while it is open, because most of those buttons insert editor constructs that only mean something in the rendered side. It comes back when you close the view.
- **.json** opens here directly in source view: there is nothing to render, so the source _is_ the document.
