import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { Annotation, Compartment, EditorState, type Extension, type Range } from '@codemirror/state'
import {
  Decoration,
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  drawSelection,
  dropCursor,
  rectangularSelection,
  crosshairCursor,
  highlightSpecialChars,
  highlightActiveLineGutter,
  highlightTrailingWhitespace,
  highlightWhitespace,
  scrollPastEnd,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view'
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  redo,
  redoDepth,
  undo,
  undoDepth,
} from '@codemirror/commands'
import {
  HighlightStyle,
  bracketMatching,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
} from '@codemirror/language'
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { json } from '@codemirror/lang-json'
import { tags } from '@lezer/highlight'
import type { FindTarget } from '@genoffice/ui'
import type { TextMode } from '../../shared/text-mode'
import type { TextTransformAction } from '../../shared/text-command'
import { fontStack, type TextEditorSettings } from '../../shared/text-editor-settings'
import { buildFindTarget, findHighlight } from './plain-find'
import { transformBlock } from './text-transforms'

/** Marks the load dispatch so replacing the buffer is not read back as a user edit */
const Loaded = Annotation.define<boolean>()

/** Notepad++-style line-ending label drawn at the end of every line that has a break. */
class EolMarkWidget extends WidgetType {
  constructor(readonly label: string) {
    super()
  }

  eq(other: EolMarkWidget): boolean {
    return other.label === this.label
  }

  toDOM(): HTMLElement {
    const span = document.createElement('span')
    span.className = 'cm-eol-mark'
    span.textContent = this.label
    span.setAttribute('aria-hidden', 'true')
    return span
  }

  ignoreEvent(): boolean {
    return true
  }
}

class BomMarkWidget extends WidgetType {
  toDOM(): HTMLElement {
    const span = document.createElement('span')
    span.className = 'cm-bom-mark'
    span.textContent = 'BOM'
    span.setAttribute('aria-hidden', 'true')
    return span
  }

  ignoreEvent(): boolean {
    return true
  }
}

/** only the visible lines are decorated, so a large log is not walked on every scroll */
function buildEolMarks(view: EditorView, label: string): DecorationSet {
  const marks: Range<Decoration>[] = []
  const doc = view.state.doc
  for (const visible of view.visibleRanges) {
    let line = doc.lineAt(visible.from)
    for (;;) {
      if (line.to < doc.length) {
        marks.push(Decoration.widget({ widget: new EolMarkWidget(label), side: 1 }).range(line.to))
      }
      if (line.to >= visible.to || line.number >= doc.lines) break
      line = doc.line(line.number + 1)
    }
  }
  return Decoration.set(marks, true)
}

const eolMarkExtension = (label: string) =>
  ViewPlugin.fromClass(
    class {
      decorations: DecorationSet

      constructor(view: EditorView) {
        this.decorations = buildEolMarks(view, label)
      }

      update(update: ViewUpdate): void {
        if (update.docChanged || update.viewportChanged) {
          this.decorations = buildEolMarks(update.view, label)
        }
      }
    },
    { decorations: (value) => value.decorations },
  )

/** the characters CodeMirror's own highlightSpecialChars does not cover */
function invisibleCharacterExtensions(
  show: boolean,
  eol: '\n' | '\r\n' | '\r',
  bom: boolean,
): Extension {
  if (!show) return []
  return [
    highlightWhitespace(),
    eolMarkExtension(eol === '\r\n' ? 'CRLF' : eol === '\r' ? 'CR' : 'LF'),
    ...(bom
      ? [
          EditorView.decorations.of(
            Decoration.set(
              [Decoration.widget({ widget: new BomMarkWidget(), side: -1 }).range(0)],
              true,
            ),
          ),
        ]
      : []),
  ]
}

export interface PlainTextEditorHandle {
  /** replace the buffer without marking the document dirty (the initial file load) */
  setDoc(text: string): void
  focus(): void
  undo(): boolean
  redo(): boolean
  canUndo(): boolean
  canRedo(): boolean
  findTarget(): FindTarget | null
  /** put the caret at the start of a 1-based line and reveal it */
  goToLine(line: number): boolean
  /** Text-menu edit: case, indentation, sorting, or a line operation */
  applyTransform(action: TextTransformAction): boolean
}

export interface TextCursorPosition {
  line: number
  /** 1-based column in UTF-16 code units, like CodeMirror's own head offset */
  column: number
}

interface Props {
  initialText: string
  mode: Extract<TextMode, 'plain' | 'json'>
  onChange: (text: string) => void
  /** persisted Text-tab view settings (font, gutters, tabs, wrapping, hidden characters) */
  settings: TextEditorSettings
  /** the file's line endings, shown at every line end while whitespace is on */
  eol: '\n' | '\r\n' | '\r'
  /** the file has a UTF-8 BOM; shown at the start while whitespace is on */
  bom: boolean
  onCursor?: (position: TextCursorPosition) => void
  className?: string
}

/** Colors come from the app's own tokens so the source view follows the light/dark theme */
const highlight = HighlightStyle.define([
  { tag: tags.propertyName, color: 'var(--accent)' },
  { tag: tags.string, color: 'var(--success)' },
  { tag: tags.number, color: 'var(--danger)' },
  { tag: tags.bool, color: 'var(--danger)' },
  { tag: tags.null, color: 'var(--text-muted)' },
  { tag: tags.bracket, color: 'var(--text-muted)' },
  { tag: tags.punctuation, color: 'var(--text-muted)' },
  { tag: tags.invalid, color: 'var(--danger)' },
])

const theme = EditorView.theme({
  '&': { height: '100%', backgroundColor: 'var(--surface)', color: 'var(--text)' },
  '.cm-content': { caretColor: 'var(--text)' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--text)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground':
    { backgroundColor: 'var(--accent-soft)' },
  '.cm-activeLine': { backgroundColor: 'var(--hover)' },
  '.cm-gutters': {
    backgroundColor: 'var(--surface)',
    color: 'var(--text-muted)',
    borderRight: '1px solid var(--border)',
  },
  '.cm-activeLineGutter': { backgroundColor: 'var(--hover)' },
})

/** Font/size/spacing live in their own theme so changing them reconfigures in place. */
function settingsTheme(settings: TextEditorSettings): Extension {
  return EditorView.theme({
    '.cm-scroller': {
      fontFamily: fontStack(settings.fontId),
      fontSize: `${settings.fontSize}px`,
      lineHeight: String(settings.lineHeight),
    },
  })
}

function viewSettingsExtensions(
  settings: TextEditorSettings,
  eol: '\n' | '\r\n' | '\r',
  bom: boolean,
): Extension {
  return [
    ...(settings.lineNumbers ? [lineNumbers(), highlightActiveLineGutter()] : []),
    ...(settings.highlightActiveLine ? [highlightActiveLine()] : []),
    ...(settings.autoCloseBrackets ? [closeBrackets()] : []),
    EditorState.tabSize.of(settings.tabSize),
    indentUnit.of(settings.indentWithTabs ? '\t' : ' '.repeat(settings.tabSize)),
    ...(settings.wordWrap ? [EditorView.lineWrapping] : []),
    invisibleCharacterExtensions(settings.showWhitespace, eol, bom),
    ...(settings.highlightTrailingWhitespace ? [highlightTrailingWhitespace()] : []),
    ...(settings.scrollPastEnd ? [scrollPastEnd()] : []),
    settingsTheme(settings),
  ]
}

function extensionsFor(mode: Props['mode']) {
  return [
    highlightSpecialChars(),
    history(),
    drawSelection(),
    dropCursor(),
    indentOnInput(),
    syntaxHighlighting(highlight),
    bracketMatching(),
    rectangularSelection(),
    crosshairCursor(),
    keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
    // JSON gets its own grammar; plain text gets none, so there is nothing to
    // mistake ordinary prose for code
    ...(mode === 'json' ? [json()] : []),
    findHighlight,
    theme,
  ]
}

export const PlainTextEditor = forwardRef<PlainTextEditorHandle, Props>(function PlainTextEditor(
  { initialText, mode, onChange, settings, eol, bom, onCursor, className },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const findTargetRef = useRef<FindTarget | null>(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const onCursorRef = useRef(onCursor)
  onCursorRef.current = onCursor
  // reconfigured in place so changing a setting never throws the undo history away
  const viewSettingsCompartment = useRef(new Compartment()).current

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const listeners = new Set<() => void>()
    const reportCursor = () => {
      const view = viewRef.current
      if (!view) return
      const head = view.state.selection.main.head
      const line = view.state.doc.lineAt(head)
      onCursorRef.current?.({ line: line.number, column: head - line.from + 1 })
    }
    const view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: initialText,
        extensions: [
          ...extensionsFor(mode),
          viewSettingsCompartment.of(viewSettingsExtensions(settings, eol, bom)),
          EditorView.contentAttributes.of({ spellcheck: 'false' }),
          EditorView.updateListener.of((update) => {
            if (update.selectionSet || update.docChanged) reportCursor()
            // the load dispatch must not read back as a user edit
            if (update.transactions.some((tr) => tr.annotation(Loaded))) return
            if (!update.docChanged) return
            onChangeRef.current(view.state.doc.toString())
            for (const listener of listeners) listener()
          }),
        ],
      }),
    })
    viewRef.current = view
    reportCursor()
    findTargetRef.current = buildFindTarget(view, (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    })
    return () => {
      view.destroy()
      viewRef.current = null
      findTargetRef.current = null
    }
    // the buffer is seeded once; later external replacements go through setDoc
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    view.dispatch({
      effects: viewSettingsCompartment.reconfigure(viewSettingsExtensions(settings, eol, bom)),
    })
  }, [settings, eol, bom, viewSettingsCompartment])

  useImperativeHandle(ref, () => ({
    setDoc(text) {
      const view = viewRef.current
      if (!view || view.state.doc.toString() === text) return
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: text },
        annotations: Loaded.of(true),
      })
    },
    focus: () => viewRef.current?.focus(),
    undo: () => (viewRef.current ? undo(viewRef.current) : false),
    redo: () => (viewRef.current ? redo(viewRef.current) : false),
    canUndo: () => (viewRef.current ? undoDepth(viewRef.current.state) > 0 : false),
    canRedo: () => (viewRef.current ? redoDepth(viewRef.current.state) > 0 : false),
    findTarget: () => findTargetRef.current,
    goToLine(line) {
      const view = viewRef.current
      if (!view) return false
      const target = Math.min(Math.max(1, Math.trunc(line) || 1), view.state.doc.lines)
      const location = view.state.doc.line(target)
      view.dispatch({
        selection: { anchor: location.from },
        effects: EditorView.scrollIntoView(location.from, { y: 'center' }),
      })
      view.focus()
      return true
    },
    applyTransform(action) {
      const view = viewRef.current
      if (!view) return false
      const doc = view.state.doc
      const selection = view.state.selection.main
      const firstLine = doc.lineAt(selection.from)
      const lastLine = doc.lineAt(selection.to)

      if (action === 'duplicate-line') {
        const block = doc.sliceString(firstLine.from, lastLine.to)
        const insertAt = lastLine.to
        view.dispatch({
          changes: { from: insertAt, insert: `\n${block}` },
          selection: { anchor: insertAt + 1 },
          userEvent: 'input',
        })
        view.focus()
        return true
      }
      if (action === 'delete-line') {
        let from = firstLine.from
        let to = lastLine.to
        if (to < doc.length) to += 1
        else if (from > 0) from -= 1
        view.dispatch({
          changes: { from, to, insert: '' },
          selection: { anchor: Math.min(from, doc.length - (to - from)) },
          userEvent: 'input',
        })
        view.focus()
        return true
      }
      if (action === 'move-line-up') {
        if (firstLine.number <= 1) return false
        const previous = doc.line(firstLine.number - 1)
        const block = doc.sliceString(firstLine.from, lastLine.to)
        const previousText = doc.sliceString(previous.from, previous.to)
        view.dispatch({
          changes: {
            from: previous.from,
            to: lastLine.to,
            insert: `${block}\n${previousText}`,
          },
          selection: { anchor: previous.from },
          userEvent: 'input',
        })
        view.focus()
        return true
      }
      if (action === 'move-line-down') {
        if (lastLine.number >= doc.lines) return false
        const next = doc.line(lastLine.number + 1)
        const block = doc.sliceString(firstLine.from, lastLine.to)
        const nextText = doc.sliceString(next.from, next.to)
        view.dispatch({
          changes: {
            from: firstLine.from,
            to: next.to,
            insert: `${nextText}\n${block}`,
          },
          selection: { anchor: firstLine.from + nextText.length + 1 },
          userEvent: 'input',
        })
        view.focus()
        return true
      }

      // block transforms work on whole lines: the selection's lines, or the document
      const from = selection.empty ? 0 : firstLine.from
      const to = selection.empty ? doc.length : lastLine.to
      const source = doc.sliceString(from, to)
      const next = transformBlock(source, action)
      if (next === source) return false
      view.dispatch({
        changes: { from, to, insert: next },
        selection: { anchor: from },
        userEvent: 'input',
      })
      view.focus()
      return true
    },
  }))

  return <div ref={hostRef} className={className} />
})
