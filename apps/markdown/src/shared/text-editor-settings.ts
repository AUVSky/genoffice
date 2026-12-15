/** Persisted view settings for the Text tab's CodeMirror surface. */
export interface TextEditorSettings {
  fontId: string
  fontSize: number
  lineHeight: number
  tabSize: number
  /** Tab / auto-indent emits "\t" instead of spaces */
  indentWithTabs: boolean
  lineNumbers: boolean
  highlightActiveLine: boolean
  autoCloseBrackets: boolean
  scrollPastEnd: boolean
  highlightTrailingWhitespace: boolean
  wordWrap: boolean
  /** spaces, tabs, line endings and BOM */
  showWhitespace: boolean
  /** scaled document overview on the right edge */
  minimap: boolean
  /** minimap width in CSS pixels */
  minimapWidth: number
  /** ask the font for contextual ligatures */
  fontLigatures: boolean
  matchBrackets: boolean
  /** highlight other occurrences of the selected text */
  highlightSelectionMatches: boolean
  showStatusBar: boolean
}

export type TextEditorPlatform = 'darwin' | 'win32' | 'linux'

export interface TextFontOption {
  id: string
  label: string
  stack: string
  /** omitted = every platform */
  platforms?: readonly TextEditorPlatform[]
}

/** Common monospace faces; every stack ends in the platform's generic fallback. */
export const TEXT_FONT_OPTIONS: readonly TextFontOption[] = [
  {
    id: 'system',
    label: 'System Mono',
    stack: "'SF Mono', Menlo, Consolas, 'Courier New', monospace",
  },
  {
    id: 'sf-mono',
    label: 'SF Mono',
    stack: "'SF Mono', Menlo, monospace",
    platforms: ['darwin'],
  },
  { id: 'menlo', label: 'Menlo', stack: 'Menlo, Consolas, monospace', platforms: ['darwin'] },
  { id: 'monaco', label: 'Monaco', stack: 'Monaco, Menlo, monospace', platforms: ['darwin'] },
  {
    id: 'consolas',
    label: 'Consolas',
    stack: "Consolas, 'Courier New', monospace",
    platforms: ['win32'],
  },
  {
    id: 'cascadia',
    label: 'Cascadia Mono',
    stack: "'Cascadia Mono', Consolas, monospace",
    platforms: ['win32'],
  },
  {
    id: 'lucida-console',
    label: 'Lucida Console',
    stack: "'Lucida Console', Consolas, monospace",
    platforms: ['win32'],
  },
  { id: 'courier', label: 'Courier New', stack: "'Courier New', Courier, monospace" },
]

/** Fonts the settings dialog should offer on this OS; the stored font stays selectable. */
export function textFontOptionsFor(platform: TextEditorPlatform): readonly TextFontOption[] {
  return TEXT_FONT_OPTIONS.filter(
    (option) => !option.platforms || option.platforms.includes(platform),
  )
}

/** The renderer's OS, matching Node's platform names used by the shell. */
export function textEditorPlatform(): TextEditorPlatform {
  if (typeof navigator === 'undefined') return 'linux'
  const platform = navigator.platform.toLowerCase()
  if (platform.includes('win')) return 'win32'
  if (platform.includes('mac')) return 'darwin'
  return 'linux'
}

export const TEXT_LINE_HEIGHTS = [1.2, 1.4, 1.6, 1.8, 2] as const
export const TEXT_TAB_SIZES = [2, 4, 8] as const
export const TEXT_MINIMAP_WIDTHS = [56, 84, 112] as const

export const DEFAULT_TEXT_EDITOR_SETTINGS: TextEditorSettings = {
  fontId: 'system',
  fontSize: 13,
  lineHeight: 1.6,
  tabSize: 4,
  indentWithTabs: false,
  lineNumbers: true,
  highlightActiveLine: true,
  autoCloseBrackets: true,
  scrollPastEnd: false,
  highlightTrailingWhitespace: false,
  wordWrap: true,
  showWhitespace: true,
  minimap: true,
  minimapWidth: 84,
  fontLigatures: false,
  matchBrackets: true,
  highlightSelectionMatches: true,
  showStatusBar: true,
}

export const TEXT_EDITOR_SETTINGS_KEY = 'mdapp.textEditorSettings'
const LEGACY_WHITESPACE_KEY = 'mdapp.textWhitespace'
const LEGACY_WRAP_KEY = 'mdapp.textWordWrap'

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

/** Font size is deliberately unbounded above 1px: the reader can type any size. */
function fontPx(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_TEXT_EDITOR_SETTINGS.fontSize
  return Math.max(1, Math.round(n))
}

/** Keep a value on one of the dialog's options so its <select> never renders blank. */
function nearestOption(value: unknown, options: readonly number[], fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return fallback
  return options.reduce(
    (best, option) => (Math.abs(option - n) < Math.abs(best - n) ? option : best),
    options[0],
  )
}

/** Keep a stored/hand-edited object inside the values the dialog actually offers. */
export function normalizeTextEditorSettings(raw: unknown): TextEditorSettings {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const fontIds = new Set(TEXT_FONT_OPTIONS.map((option) => option.id))
  const fontId =
    typeof value.fontId === 'string' && fontIds.has(value.fontId)
      ? value.fontId
      : DEFAULT_TEXT_EDITOR_SETTINGS.fontId
  return {
    fontId,
    fontSize: fontPx(value.fontSize),
    lineHeight: nearestOption(
      value.lineHeight,
      TEXT_LINE_HEIGHTS,
      DEFAULT_TEXT_EDITOR_SETTINGS.lineHeight,
    ),
    tabSize: (TEXT_TAB_SIZES as readonly number[]).includes(Number(value.tabSize))
      ? Number(value.tabSize)
      : DEFAULT_TEXT_EDITOR_SETTINGS.tabSize,
    indentWithTabs: bool(value.indentWithTabs, DEFAULT_TEXT_EDITOR_SETTINGS.indentWithTabs),
    lineNumbers: bool(value.lineNumbers, DEFAULT_TEXT_EDITOR_SETTINGS.lineNumbers),
    highlightActiveLine: bool(
      value.highlightActiveLine,
      DEFAULT_TEXT_EDITOR_SETTINGS.highlightActiveLine,
    ),
    autoCloseBrackets: bool(
      value.autoCloseBrackets,
      DEFAULT_TEXT_EDITOR_SETTINGS.autoCloseBrackets,
    ),
    scrollPastEnd: bool(value.scrollPastEnd, DEFAULT_TEXT_EDITOR_SETTINGS.scrollPastEnd),
    highlightTrailingWhitespace: bool(
      value.highlightTrailingWhitespace,
      DEFAULT_TEXT_EDITOR_SETTINGS.highlightTrailingWhitespace,
    ),
    wordWrap: bool(value.wordWrap, DEFAULT_TEXT_EDITOR_SETTINGS.wordWrap),
    showWhitespace: bool(value.showWhitespace, DEFAULT_TEXT_EDITOR_SETTINGS.showWhitespace),
    minimap: bool(value.minimap, DEFAULT_TEXT_EDITOR_SETTINGS.minimap),
    minimapWidth: nearestOption(
      value.minimapWidth,
      TEXT_MINIMAP_WIDTHS,
      DEFAULT_TEXT_EDITOR_SETTINGS.minimapWidth,
    ),
    fontLigatures: bool(value.fontLigatures, DEFAULT_TEXT_EDITOR_SETTINGS.fontLigatures),
    matchBrackets: bool(value.matchBrackets, DEFAULT_TEXT_EDITOR_SETTINGS.matchBrackets),
    highlightSelectionMatches: bool(
      value.highlightSelectionMatches,
      DEFAULT_TEXT_EDITOR_SETTINGS.highlightSelectionMatches,
    ),
    showStatusBar: bool(value.showStatusBar, DEFAULT_TEXT_EDITOR_SETTINGS.showStatusBar),
  }
}

type SettingsStorage = Pick<Storage, 'getItem' | 'setItem'>

function storageOrNull(storage?: SettingsStorage): SettingsStorage | null {
  if (storage) return storage
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** Load, migrating the two older per-toggle keys when no settings object exists yet. */
export function loadTextEditorSettings(storage?: SettingsStorage): TextEditorSettings {
  const store = storageOrNull(storage)
  if (!store) return { ...DEFAULT_TEXT_EDITOR_SETTINGS }
  try {
    const raw = store.getItem(TEXT_EDITOR_SETTINGS_KEY)
    if (raw) return normalizeTextEditorSettings(JSON.parse(raw))
    const whitespace = store.getItem(LEGACY_WHITESPACE_KEY)
    const wrap = store.getItem(LEGACY_WRAP_KEY)
    return normalizeTextEditorSettings({
      ...DEFAULT_TEXT_EDITOR_SETTINGS,
      ...(whitespace === null ? {} : { showWhitespace: whitespace === '1' }),
      ...(wrap === null ? {} : { wordWrap: wrap === '1' }),
    })
  } catch {
    return { ...DEFAULT_TEXT_EDITOR_SETTINGS }
  }
}

export function saveTextEditorSettings(
  settings: TextEditorSettings,
  storage?: SettingsStorage,
): void {
  const store = storageOrNull(storage)
  if (!store) return
  try {
    store.setItem(TEXT_EDITOR_SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // settings still apply for this session
  }
}

export function fontStack(fontId: string): string {
  return (
    TEXT_FONT_OPTIONS.find((option) => option.id === fontId)?.stack ?? TEXT_FONT_OPTIONS[0].stack
  )
}
