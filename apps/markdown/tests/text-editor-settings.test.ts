import { describe, expect, it } from 'vitest'
import {
  DEFAULT_TEXT_EDITOR_SETTINGS,
  TEXT_EDITOR_SETTINGS_KEY,
  loadTextEditorSettings,
  normalizeTextEditorSettings,
  saveTextEditorSettings,
  textFontOptionsFor,
} from '../src/shared/text-editor-settings'

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value)
    },
    values,
  }
}

describe('text editor settings', () => {
  it('ships sensible defaults', () => {
    expect(loadTextEditorSettings(memoryStorage())).toEqual(DEFAULT_TEXT_EDITOR_SETTINGS)
    expect(DEFAULT_TEXT_EDITOR_SETTINGS).toMatchObject({
      fontSize: 13,
      tabSize: 4,
      lineNumbers: true,
      wordWrap: true,
      showWhitespace: true,
      minimap: true,
      minimapWidth: 84,
      matchBrackets: true,
      highlightSelectionMatches: true,
      showStatusBar: true,
    })
  })

  it('leaves font size unbounded while fixing the other invalid values', () => {
    const settings = normalizeTextEditorSettings({
      fontId: 'missing',
      fontSize: 999,
      lineHeight: 9,
      tabSize: 3,
      lineNumbers: 'yes',
      wordWrap: false,
    })
    expect(settings.fontId).toBe(DEFAULT_TEXT_EDITOR_SETTINGS.fontId)
    expect(settings.fontSize).toBe(999)
    expect(settings.lineHeight).toBe(2)
    expect(settings.tabSize).toBe(DEFAULT_TEXT_EDITOR_SETTINGS.tabSize)
    expect(settings.lineNumbers).toBe(true)
    expect(settings.wordWrap).toBe(false)
  })

  it('keeps any positive font size and falls back only for zero/invalid', () => {
    expect(normalizeTextEditorSettings({ fontSize: 80 }).fontSize).toBe(80)
    expect(normalizeTextEditorSettings({ fontSize: 0.4 }).fontSize).toBe(1)
    expect(normalizeTextEditorSettings({ fontSize: 0 }).fontSize).toBe(
      DEFAULT_TEXT_EDITOR_SETTINGS.fontSize,
    )
    expect(normalizeTextEditorSettings({ fontSize: 'not a number' }).fontSize).toBe(
      DEFAULT_TEXT_EDITOR_SETTINGS.fontSize,
    )
  })

  it('migrates the two old per-toggle keys when no settings object exists', () => {
    const settings = loadTextEditorSettings(
      memoryStorage({ 'mdapp.textWhitespace': '0', 'mdapp.textWordWrap': '0' }),
    )
    expect(settings.showWhitespace).toBe(false)
    expect(settings.wordWrap).toBe(false)
    expect(settings.fontSize).toBe(DEFAULT_TEXT_EDITOR_SETTINGS.fontSize)
  })

  it('round-trips through storage and ignores corrupt JSON', () => {
    const storage = memoryStorage()
    const custom = normalizeTextEditorSettings({
      ...DEFAULT_TEXT_EDITOR_SETTINGS,
      fontId: 'menlo',
      fontSize: 18,
      tabSize: 2,
      indentWithTabs: true,
    })
    saveTextEditorSettings(custom, storage)
    expect(loadTextEditorSettings(storage)).toEqual(custom)

    storage.values.set(TEXT_EDITOR_SETTINGS_KEY, '{not json')
    expect(loadTextEditorSettings(storage)).toEqual(DEFAULT_TEXT_EDITOR_SETTINGS)
  })

  it('keeps the minimap width on a preset and defaults unknown toggles', () => {
    expect(normalizeTextEditorSettings({ minimapWidth: 100 }).minimapWidth).toBe(112)
    expect(normalizeTextEditorSettings({ minimapWidth: 1 }).minimapWidth).toBe(56)
    expect(normalizeTextEditorSettings({ fontLigatures: 'yes' }).fontLigatures).toBe(false)
    expect(normalizeTextEditorSettings({ showStatusBar: false }).showStatusBar).toBe(false)
  })

  it('offers the faces each desktop actually ships', () => {
    const ids = (platform: 'darwin' | 'win32' | 'linux') =>
      textFontOptionsFor(platform).map((option) => option.id)

    expect(ids('win32')).toEqual(
      expect.arrayContaining(['system', 'consolas', 'cascadia', 'lucida-console', 'courier']),
    )
    expect(ids('win32')).not.toContain('menlo')
    expect(ids('win32')).not.toContain('monaco')
    expect(ids('win32')).not.toContain('sf-mono')

    expect(ids('darwin')).toEqual(expect.arrayContaining(['system', 'sf-mono', 'menlo', 'monaco']))
    expect(ids('darwin')).not.toContain('consolas')

    expect(ids('linux')).toEqual(expect.arrayContaining(['system', 'courier']))
    expect(ids('linux')).not.toContain('cascadia')
  })
})
