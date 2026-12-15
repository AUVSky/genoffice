import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n/locale'
import {
  TEXT_FONT_OPTIONS,
  TEXT_LINE_HEIGHTS,
  TEXT_MINIMAP_WIDTHS,
  TEXT_TAB_SIZES,
  textEditorPlatform,
  textFontOptionsFor,
  type TextEditorSettings,
} from '../../shared/text-editor-settings'

type BooleanSetting =
  | 'lineNumbers'
  | 'highlightActiveLine'
  | 'autoCloseBrackets'
  | 'scrollPastEnd'
  | 'highlightTrailingWhitespace'
  | 'wordWrap'
  | 'showWhitespace'
  | 'minimap'
  | 'fontLigatures'
  | 'matchBrackets'
  | 'highlightSelectionMatches'
  | 'showStatusBar'

interface Props {
  settings: TextEditorSettings
  onChange: (patch: Partial<TextEditorSettings>) => void
  onReset: () => void
  onClose: () => void
}

/** Text-tab view settings. Every control writes through immediately; Done only closes. */
export function TextEditorSettingsDialog({ settings, onChange, onReset, onClose }: Props) {
  const { t } = useI18n()
  const dialogRef = useRef<HTMLDivElement>(null)
  const [fontSizeText, setFontSizeText] = useState(String(settings.fontSize))

  useEffect(() => {
    setFontSizeText(String(settings.fontSize))
  }, [settings.fontSize])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    dialogRef.current?.focus()
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  const checkbox = (key: BooleanSetting, label: string) => (
    <label className="text-settings-check">
      <input
        type="checkbox"
        checked={settings[key]}
        onChange={(event) =>
          onChange({ [key]: event.target.checked } as Partial<TextEditorSettings>)
        }
      />
      <span>{label}</span>
    </label>
  )

  // A font stored on another OS stays selectable instead of leaving the
  // <select> blank; the rest of the list follows this machine's faces.
  const availableFonts = textFontOptionsFor(textEditorPlatform())
  const fontOptions = availableFonts.some((option) => option.id === settings.fontId)
    ? availableFonts
    : [
        ...availableFonts,
        ...TEXT_FONT_OPTIONS.filter((option) => option.id === settings.fontId),
      ]

  return (
    <div className="text-settings-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="text-settings-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="text-settings-title"
        tabIndex={-1}
        ref={dialogRef}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h3 className="text-settings-title" id="text-settings-title">
          {t('textSettingsTitle')}
        </h3>

        <div className="text-settings-grid">
          <label className="text-settings-row">
            <span className="text-settings-label">{t('textSettingsFont')}</span>
            <select
              value={settings.fontId}
              onChange={(event) => onChange({ fontId: event.target.value })}
            >
              {fontOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <div className="text-settings-row">
            <span className="text-settings-label">{t('textSettingsFontSize')}</span>
            <div className="text-settings-number">
              <button
                type="button"
                onClick={() => onChange({ fontSize: Math.max(1, settings.fontSize - 1) })}
                aria-label={`${t('textSettingsFontSize')} −`}
              >
                −
              </button>
              <input
                type="number"
                inputMode="numeric"
                step={1}
                value={fontSizeText}
                aria-label={t('textSettingsFontSize')}
                onChange={(event) => {
                  const raw = event.target.value
                  setFontSizeText(raw)
                  const size = Number(raw)
                  if (Number.isFinite(size) && size >= 1) {
                    onChange({ fontSize: Math.round(size) })
                  }
                }}
                onBlur={() => setFontSizeText(String(settings.fontSize))}
              />
              <button
                type="button"
                onClick={() => onChange({ fontSize: settings.fontSize + 1 })}
                aria-label={`${t('textSettingsFontSize')} +`}
              >
                +
              </button>
              <span className="text-settings-unit">px</span>
            </div>
          </div>

          <label className="text-settings-row">
            <span className="text-settings-label">{t('textSettingsLineHeight')}</span>
            <select
              value={settings.lineHeight}
              onChange={(event) => onChange({ lineHeight: Number(event.target.value) })}
            >
              {TEXT_LINE_HEIGHTS.map((height) => (
                <option key={height} value={height}>
                  {height.toFixed(1)}
                </option>
              ))}
            </select>
          </label>

          <label className="text-settings-row">
            <span className="text-settings-label">{t('textSettingsTabSize')}</span>
            <select
              value={settings.tabSize}
              onChange={(event) => onChange({ tabSize: Number(event.target.value) })}
            >
              {TEXT_TAB_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>

          <label className="text-settings-row">
            <span className="text-settings-label">{t('textSettingsIndent')}</span>
            <select
              value={settings.indentWithTabs ? 'tabs' : 'spaces'}
              onChange={(event) => onChange({ indentWithTabs: event.target.value === 'tabs' })}
            >
              <option value="spaces">{t('textSettingsSpaces')}</option>
              <option value="tabs">{t('textSettingsTabs')}</option>
            </select>
          </label>

          <label className="text-settings-row">
            <span className="text-settings-label">{t('textSettingsMinimapWidth')}</span>
            <select
              value={settings.minimapWidth}
              disabled={!settings.minimap}
              onChange={(event) => onChange({ minimapWidth: Number(event.target.value) })}
            >
              {TEXT_MINIMAP_WIDTHS.map((width) => (
                <option key={width} value={width}>
                  {width} px
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="text-settings-checks">
          {checkbox('lineNumbers', t('textSettingsLineNumbers'))}
          {checkbox('highlightActiveLine', t('textSettingsActiveLine'))}
          {checkbox('autoCloseBrackets', t('textSettingsAutoClose'))}
          {checkbox('matchBrackets', t('textSettingsMatchBrackets'))}
          {checkbox('highlightSelectionMatches', t('textSettingsSelectionMatches'))}
          {checkbox('fontLigatures', t('textSettingsLigatures'))}
          {checkbox('wordWrap', t('textWordWrap'))}
          {checkbox('showWhitespace', t('textShowWhitespace'))}
          {checkbox('minimap', t('textSettingsMinimap'))}
          {checkbox('highlightTrailingWhitespace', t('textSettingsTrailing'))}
          {checkbox('scrollPastEnd', t('textSettingsScrollPastEnd'))}
          {checkbox('showStatusBar', t('textSettingsStatusBar'))}
        </div>

        <div className="text-settings-actions">
          <button type="button" className="text-settings-btn" onClick={onReset}>
            {t('textSettingsReset')}
          </button>
          <button
            type="button"
            className="text-settings-btn text-settings-primary"
            onClick={onClose}
          >
            {t('textSettingsDone')}
          </button>
        </div>
      </div>
    </div>
  )
}
