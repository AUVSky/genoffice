import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import {
  Annotation,
  Compartment,
  EditorState,
  StateField,
  type Extension,
  type Range,
} from '@codemirror/state'
import {
  Decoration,
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  dropCursor,
  rectangularSelection,
  crosshairCursor,
  highlightSpecialChars,
  highlightActiveLineGutter,
  highlightTrailingWhitespace,
  highlightWhitespace,
  scrollPastEnd,
  ViewPlugin,
  type Command,
  type DecorationSet,
  type ViewUpdate,
  WidgetType,
} from '@codemirror/view'
import {
  addCursorAbove,
  addCursorBelow,
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  redo,
  redoDepth,
  selectAll,
  simplifySelection,
  undo,
  undoDepth,
} from '@codemirror/commands'
import {
  highlightSelectionMatches,
  selectNextOccurrence,
  selectSelectionMatches,
} from '@codemirror/search'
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
import { attachMinimap, type MinimapController } from './text-minimap'
import { transformBlock } from './text-transforms'

/** Marks the load dispatch so replacing the buffer is not read back as a user edit */
const Loaded = Annotation.define<boolean>()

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

/** the characters CodeMirror's own highlightSpecialChars does not cover */
function invisibleCharacterExtensions(show: boolean, bom: boolean): Extension {
  if (!show) return []
  return [
    highlightWhitespace(),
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

/** One mark per selected line of every non-primary range; the primary range is
 * the browser's own selection, which already paints blue and white. */
const multiSelectionMark = Decoration.mark({ class: 'cm-multi-selection' })

function buildMultiSelectionDecorations(state: EditorState): DecorationSet {
  const { ranges, main } = state.selection
  if (ranges.length < 2) return Decoration.none
  const marks: Range<Decoration>[] = []
  for (const range of ranges) {
    if (range.eq(main) || range.empty) continue
    const first = state.doc.lineAt(range.from).number
    const last = state.doc.lineAt(range.to).number
    for (let number = first; number <= last; number++) {
      const line = state.doc.line(number)
      const from = Math.max(range.from, line.from)
      const to = Math.min(range.to, line.to)
      if (to > from) marks.push(multiSelectionMark.range(from, to))
    }
  }
  return Decoration.set(marks, true)
}

const multiSelectionField = StateField.define<DecorationSet>({
  create: buildMultiSelectionDecorations,
  update(decorations, transaction) {
    if (!transaction.docChanged && !transaction.selection) return decorations
    return buildMultiSelectionDecorations(transaction.state)
  },
  provide: (field) => EditorView.decorations.from(field),
})

/** Secondary carets are DOM overlays because the browser only draws the main one. */
class MultiCursorLayer {
  private readonly layer: HTMLDivElement
  private readonly observer: ResizeObserver | null
  private frame = 0
  private readonly onScroll = () => this.schedule()

  constructor(private readonly view: EditorView) {
    this.layer = document.createElement('div')
    this.layer.className = 'cm-multiCursorLayer'
    this.layer.setAttribute('aria-hidden', 'true')
    view.dom.appendChild(this.layer)
    view.scrollDOM.addEventListener('scroll', this.onScroll, { passive: true })
    this.observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(this.onScroll)
    this.observer?.observe(view.dom)
    this.schedule()
  }

  update(update: ViewUpdate): void {
    if (
      update.selectionSet ||
      update.docChanged ||
      update.viewportChanged ||
      update.focusChanged ||
      update.geometryChanged
    ) {
      this.schedule()
    }
  }

  destroy(): void {
    if (this.frame) cancelAnimationFrame(this.frame)
    this.view.scrollDOM.removeEventListener('scroll', this.onScroll)
    this.observer?.disconnect()
    this.layer.remove()
  }

  private schedule = (): void => {
    if (this.frame) return
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      this.render()
    })
  }

  private render(): void {
    const { ranges, main } = this.view.state.selection
    this.layer.replaceChildren()
    if (ranges.length < 2 || !this.view.hasFocus) return
    const root = this.view.dom.getBoundingClientRect()
    for (const range of ranges) {
      if (range.eq(main)) continue
      const coords = this.view.coordsAtPos(range.head)
      if (!coords) continue
      const caret = document.createElement('div')
      caret.className = 'cm-multiCursor'
      caret.style.left = `${coords.left - root.left}px`
      caret.style.top = `${coords.top - root.top}px`
      caret.style.height = `${Math.max(1, coords.bottom - coords.top)}px`
      this.layer.appendChild(caret)
    }
  }
}

const multiCursorPlugin = ViewPlugin.fromClass(MultiCursorLayer)

const multiCursorKeymap = keymap.of([
  { key: 'Mod-d', run: selectNextOccurrence, preventDefault: true },
  { key: 'Mod-Shift-l', run: selectSelectionMatches, preventDefault: true },
])

export type MultiCursorAction =
  | 'add-cursor-above'
  | 'add-cursor-below'
  | 'select-next-occurrence'
  | 'select-all-occurrences'
  | 'select-all'
  | 'simplify-selection'

const multiCursorCommands: Record<MultiCursorAction, Command> = {
  'add-cursor-above': addCursorAbove,
  'add-cursor-below': addCursorBelow,
  'select-next-occurrence': selectNextOccurrence,
  'select-all-occurrences': selectSelectionMatches,
  'select-all': selectAll,
  'simplify-selection': simplifySelection,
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
  /** Sublime-style multi-cursor / selection command */
  runMultiCursor(action: MultiCursorAction): boolean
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
  '.cm-dropCursor': { borderLeftColor: 'var(--text)' },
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
      fontVariantLigatures: settings.fontLigatures ? 'contextual' : 'none',
    },
  })
}

function viewSettingsExtensions(settings: TextEditorSettings, bom: boolean): Extension {
  return [
    ...(settings.lineNumbers ? [lineNumbers(), highlightActiveLineGutter()] : []),
    ...(settings.highlightActiveLine ? [highlightActiveLine()] : []),
    ...(settings.autoCloseBrackets ? [closeBrackets()] : []),
    ...(settings.matchBrackets ? [bracketMatching()] : []),
    ...(settings.highlightSelectionMatches ? [highlightSelectionMatches()] : []),
    EditorState.tabSize.of(settings.tabSize),
    indentUnit.of(settings.indentWithTabs ? '\t' : ' '.repeat(settings.tabSize)),
    ...(settings.wordWrap ? [EditorView.lineWrapping] : []),
    invisibleCharacterExtensions(settings.showWhitespace, bom),
    ...(settings.highlightTrailingWhitespace ? [highlightTrailingWhitespace()] : []),
    ...(settings.scrollPastEnd ? [scrollPastEnd()] : []),
    settingsTheme(settings),
  ]
}

// Native selection on purpose (no drawSelection): CodeMirror paints its
// selection layer behind the content, where an opaque active-line background
// hides a one-line selection. The browser paints its selection above line
// backgrounds and recolours the ink; styles.css owns the blue.
function extensionsFor(mode: Props['mode']) {
  return [
    highlightSpecialChars(),
    history(),
    dropCursor(),
    indentOnInput(),
    syntaxHighlighting(highlight),
    EditorState.allowMultipleSelections.of(true),
    multiSelectionField,
    multiCursorPlugin,
    rectangularSelection(),
    crosshairCursor(),
    keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
    multiCursorKeymap,
    // JSON gets its own grammar; plain text gets none, so there is nothing to
    // mistake ordinary prose for code
    ...(mode === 'json' ? [json()] : []),
    findHighlight,
    theme,
  ]
}

export const PlainTextEditor = forwardRef<PlainTextEditorHandle, Props>(function PlainTextEditor(
  { initialText, mode, onChange, settings, bom, onCursor, className },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const findTargetRef = useRef<FindTarget | null>(null)
  const minimapRef = useRef<HTMLCanvasElement>(null)
  const minimapControllerRef = useRef<MinimapController | null>(null)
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
          viewSettingsCompartment.of(viewSettingsExtensions(settings, bom)),
          EditorView.contentAttributes.of({ spellcheck: 'false' }),
          EditorView.updateListener.of((update) => {
            minimapControllerRef.current?.update(update)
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
      effects: viewSettingsCompartment.reconfigure(viewSettingsExtensions(settings, bom)),
    })
  }, [settings, bom, viewSettingsCompartment])

  useEffect(() => {
    const view = viewRef.current
    const canvas = minimapRef.current
    if (!view || !canvas) return
    const controller = attachMinimap(view, canvas)
    minimapControllerRef.current = controller
    return () => {
      controller.destroy()
      if (minimapControllerRef.current === controller) minimapControllerRef.current = null
    }
  }, [settings.minimap, settings.minimapWidth, mode])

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
    runMultiCursor(action) {
      const view = viewRef.current
      if (!view) return false
      const command = multiCursorCommands[action]
      const handled = command(view)
      view.focus()
      return handled
    },
  }))

  return (
    <>
      <div ref={hostRef} className={className} />
      {settings.minimap && (
        <canvas
          ref={minimapRef}
          className="text-minimap"
          aria-hidden="true"
          style={{ flex: `0 0 ${settings.minimapWidth}px`, width: settings.minimapWidth }}
        />
      )}
    </>
  )
})
