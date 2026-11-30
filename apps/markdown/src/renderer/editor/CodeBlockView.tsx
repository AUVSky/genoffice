import { useEffect, useRef, useState } from 'react'
import { NodeViewContent, NodeViewWrapper } from '@tiptap/react'
import type { NodeViewProps } from '@tiptap/react'
import { Dropdown } from '@genoffice/ui'
import { t, type StringKey } from '../i18n/locale'
import { showToast } from '../components/toast-bus'
import {
  DIAGRAM_EXPORT_QUALITIES,
  diagramExportScale,
  loadDiagramExportQuality,
  normalizeDiagramExportQuality,
  saveDiagramExportQuality,
  subscribeDiagramExportQuality,
  type DiagramExportQuality,
} from '../../shared/diagram-export-quality'
import {
  DIAGRAM_EXPORT_RASTER_LIMITS,
  DIAGRAM_LANGUAGES,
  DIAGRAM_MAX_WIDTH_PX,
  diagramLanguage,
  diagramSvgToPng,
  parseSvgViewBox,
  pinSvgIntrinsicSize,
  renderDiagram,
} from './diagrams'
import type { DiagramLanguage, DiagramResult } from './diagrams'

const LANGUAGES = [
  'plaintext',
  'bash',
  'c',
  'cpp',
  'csharp',
  'css',
  'diff',
  'dockerfile',
  'go',
  'graphql',
  'html',
  'java',
  'javascript',
  'json',
  'kotlin',
  'lua',
  'markdown',
  'objectivec',
  'php',
  'python',
  'r',
  'ruby',
  'rust',
  'scala',
  'scss',
  'sql',
  'swift',
  'typescript',
  'xml',
  'yaml',
  ...DIAGRAM_LANGUAGES,
].sort()

const RERENDER_DEBOUNCE_MS = 300

const QUALITY_LABEL: Record<DiagramExportQuality, StringKey> = {
  standard: 'diagramQualityStandard',
  high: 'diagramQualityHigh',
  ultra: 'diagramQualityUltra',
}

export function CodeBlockView({ node, updateAttributes, editor, getPos }: NodeViewProps) {
  const [copied, setCopied] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [quality, setQuality] = useState<DiagramExportQuality>(() => loadDiagramExportQuality())
  const copyTimerRef = useRef<number | null>(null)
  const mountedRef = useRef(true)
  const language = String(node.attrs.language ?? '') || 'plaintext'
  const diagramLang = diagramLanguage(language)
  const source = node.textContent

  const [rendered, setRendered] = useState<{
    language: DiagramLanguage
    result: DiagramResult
  } | null>(null)
  // a result for another language is stale the moment the fence is relabelled
  const diagram = rendered && rendered.language === diagramLang ? rendered.result : null
  const hasDiagramRef = useRef(false)
  hasDiagramRef.current = diagram !== null
  const [caretInside, setCaretInside] = useState(false)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
    }
  }, [])

  useEffect(() => subscribeDiagramExportQuality(setQuality), [])

  useEffect(() => {
    if (!diagramLang) return
    const update = () => {
      const pos = getPos()
      if (pos === undefined) return
      // size from the live document: the `node` prop lags one render behind a paste/IME commit
      const current = editor.state.doc.nodeAt(pos)
      if (!current) return
      const { from, to } = editor.state.selection
      setCaretInside(from >= pos && to <= pos + current.nodeSize)
    }
    update()
    editor.on('selectionUpdate', update)
    return () => {
      editor.off('selectionUpdate', update)
    }
  }, [editor, getPos, diagramLang])

  useEffect(() => {
    if (!diagramLang || !source.trim()) {
      setRendered(null)
      return
    }
    let cancelled = false
    // first paint right away, then debounce while the user types
    const delay = hasDiagramRef.current ? RERENDER_DEBOUNCE_MS : 0
    const timer = window.setTimeout(() => {
      void renderDiagram(diagramLang, source).then((result) => {
        if (!cancelled) setRendered({ language: diagramLang, result })
      })
    }, delay)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [diagramLang, source])

  const copy = () => {
    void navigator.clipboard
      .writeText(node.textContent)
      .then(() => {
        if (!mountedRef.current) return
        if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
        setCopied(true)
        copyTimerRef.current = window.setTimeout(() => {
          copyTimerRef.current = null
          setCopied(false)
        }, 1500)
      })
      .catch(() => {})
  }

  const editSource = () => {
    const pos = getPos()
    if (pos === undefined || !editor.isEditable) return
    editor
      .chain()
      .focus()
      .setTextSelection(pos + node.nodeSize - 1)
      .run()
  }

  const changeQuality = (next: string) => {
    const normalized = normalizeDiagramExportQuality(next)
    saveDiagramExportQuality(normalized)
    setQuality(normalized)
  }

  const exportDiagramImage = async () => {
    if (!diagram?.ok || exporting) return
    setExporting(true)
    try {
      const png = await diagramSvgToPng(
        diagram.svg,
        DIAGRAM_MAX_WIDTH_PX,
        diagramExportScale(quality),
        DIAGRAM_EXPORT_RASTER_LIMITS,
      )
      if (!png) {
        showToast(t('diagramExportFailed'), 'error')
        return
      }
      // Mermaid emits width="100%": give the saved SVG an intrinsic size so
      // viewers and office apps open it at the diagram's own proportions.
      const viewBox = parseSvgViewBox(diagram.svg)
      const svg = viewBox
        ? pinSvgIntrinsicSize(diagram.svg, viewBox.width, viewBox.height)
        : diagram.svg
      const result = await window.markdownApi.exportDiagram({
        svg,
        pngBase64: png.base64,
        suggestedName: `${diagramLang}-diagram`,
      })
      if (!result.ok) showToast(t('diagramExportFailed'), 'error')
    } catch (err) {
      console.error('[markdown] diagram export failed:', err)
      showToast(t('diagramExportFailed'), 'error')
    } finally {
      setExporting(false)
    }
  }

  const hasPicture = diagram?.ok === true
  const showSource = !hasPicture || caretInside
  const error = diagram && !diagram.ok && source.trim() ? diagram.error : null

  const className = [
    'md-codeblock',
    diagramLang && 'md-diagram',
    !showSource && 'md-diagram-collapsed',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <NodeViewWrapper className={className} data-diagram={hasPicture ? 'rendered' : undefined}>
      <div className="md-codeblock-bar" contentEditable={false}>
        <Dropdown
          className="md-codeblock-lang"
          value={LANGUAGES.includes(language) ? language : 'plaintext'}
          disabled={!editor.isEditable}
          options={LANGUAGES.map((lang) => ({ value: lang, label: lang }))}
          onPick={(lang) => updateAttributes({ language: lang === 'plaintext' ? null : lang })}
        />
        <button
          type="button"
          className="md-codeblock-copy"
          onClick={copy}
          aria-live="polite"
          aria-label={copied ? t('codeCopied') : t('codeCopy')}
        >
          {copied ? t('codeCopied') : t('codeCopy')}
        </button>
        {diagram?.ok && (
          <>
            <label className="md-codeblock-quality" title={t('diagramQuality')}>
              <span>PNG</span>
              <select
                value={quality}
                aria-label={t('diagramQuality')}
                onChange={(event) => changeQuality(event.target.value)}
              >
                {DIAGRAM_EXPORT_QUALITIES.map((option) => (
                  <option key={option.id} value={option.id}>
                    {t(QUALITY_LABEL[option.id])}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="md-codeblock-copy md-codeblock-export"
              disabled={exporting}
              onClick={() => void exportDiagramImage()}
              aria-label={t('diagramExport')}
            >
              {exporting ? t('diagramExporting') : t('diagramExport')}
            </button>
          </>
        )}
      </div>
      <pre>
        <NodeViewContent<'code'> as="code" />
      </pre>
      {error && (
        <div className="md-diagram-error" contentEditable={false}>
          {t('mermaidError')}: {error}
        </div>
      )}
      {diagram?.ok && (
        <div
          className="md-diagram-preview"
          contentEditable={false}
          onClick={editSource}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              editSource()
            }
          }}
          role="button"
          tabIndex={0}
          dangerouslySetInnerHTML={{ __html: diagram.svg }}
        />
      )}
    </NodeViewWrapper>
  )
}
