import type { NewImage } from '@genoffice/docx-engine'
import { MERMAID_LANGUAGE, renderMermaid } from './mermaid'
import { WAVEDROM_LANGUAGE, renderWavedrom } from './wavedrom'

/** Fenced-code languages that render as a picture instead of source */
export const DIAGRAM_LANGUAGES = [MERMAID_LANGUAGE, WAVEDROM_LANGUAGE] as const
export type DiagramLanguage = (typeof DIAGRAM_LANGUAGES)[number]

export type DiagramResult = { ok: true; svg: string } | { ok: false; error: string }

export function diagramLanguage(language: unknown): DiagramLanguage | null {
  return (DIAGRAM_LANGUAGES as readonly unknown[]).includes(language)
    ? (language as DiagramLanguage)
    : null
}

export function renderDiagram(language: DiagramLanguage, source: string): Promise<DiagramResult> {
  return language === WAVEDROM_LANGUAGE ? renderWavedrom(source) : renderMermaid(source)
}

const VIEWBOX_RE =
  /\bviewBox\s*=\s*["']\s*(-?[\d.]+)[\s,]+(-?[\d.]+)[\s,]+(-?[\d.]+)[\s,]+(-?[\d.]+)\s*["']/

/** Fallback doc width when maxWidthPx is missing or invalid (matches DOCX_MAX_IMAGE_PX) */
export const DIAGRAM_FALLBACK_MAX_WIDTH_PX = 620
/** Sane upper bound for the requested doc width so callers cannot blow up layout */
export const DIAGRAM_MAX_WIDTH_PX = 2048
/** Hard cap for a canvas dimension in DOCX/PDF exports */
export const DIAGRAM_MAX_CANVAS_DIM_PX = 4096
/** HiDPI raster scale for diagram PNGs embedded in DOCX/PDF */
export const DIAGRAM_RASTER_SCALE = 2

export interface DiagramRasterLimits {
  maxDim: number
  maxPixels: number
}

const DEFAULT_RASTER_LIMITS: DiagramRasterLimits = {
  maxDim: DIAGRAM_MAX_CANVAS_DIM_PX,
  maxPixels: Number.POSITIVE_INFINITY,
}

/** Standalone images may be larger, but stay inside a 16 MP / 8192 px budget. */
export const DIAGRAM_EXPORT_RASTER_LIMITS: DiagramRasterLimits = {
  maxDim: 8192,
  maxPixels: 16_000_000,
}

/** Comma-tolerant viewBox parse; null when missing, malformed, or non-positive */
export function parseSvgViewBox(svg: string): { width: number; height: number } | null {
  if (typeof svg !== 'string') return null
  const box = VIEWBOX_RE.exec(svg)
  if (!box) return null
  const width = Math.ceil(Number(box[3]))
  const height = Math.ceil(Number(box[4]))
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null
  }
  return { width, height }
}

/** Clamp the requested doc width to a positive finite value within a sane cap */
export function clampDiagramMaxWidth(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n) || n <= 0) return DIAGRAM_FALLBACK_MAX_WIDTH_PX
  return Math.min(Math.floor(n), DIAGRAM_MAX_WIDTH_PX)
}

export interface DiagramRasterSize {
  widthPx: number
  heightPx: number
  canvasWidth: number
  canvasHeight: number
}

/**
 * Doc size plus backing canvas size for a viewBox; null for invalid input.
 * The canvas is scaled down proportionally to fit the caller's pixel budget, so
 * huge diagrams cannot allocate unbounded bitmaps.
 */
export function computeDiagramRasterSize(
  viewBoxWidth: number,
  viewBoxHeight: number,
  maxWidthPx: unknown,
  scale: number = DIAGRAM_RASTER_SCALE,
  limits: DiagramRasterLimits = DEFAULT_RASTER_LIMITS,
): DiagramRasterSize | null {
  if (
    !Number.isFinite(viewBoxWidth) ||
    !Number.isFinite(viewBoxHeight) ||
    viewBoxWidth <= 0 ||
    viewBoxHeight <= 0
  ) {
    return null
  }
  const clampedMax = clampDiagramMaxWidth(maxWidthPx)
  const widthPx = Math.max(1, Math.min(Math.floor(viewBoxWidth), clampedMax))
  const heightPx = Math.max(1, Math.round((viewBoxHeight * widthPx) / viewBoxWidth))
  const rasterScale =
    Number.isFinite(scale) && scale > 0 ? Math.min(scale, 16) : DIAGRAM_RASTER_SCALE
  let canvasWidth = Math.max(1, Math.floor(viewBoxWidth * rasterScale))
  let canvasHeight = Math.max(1, Math.floor(viewBoxHeight * rasterScale))
  let factor = 1
  const peak = Math.max(canvasWidth, canvasHeight)
  if (peak > limits.maxDim) factor = limits.maxDim / peak
  const pixels = canvasWidth * factor * canvasHeight * factor
  if (Number.isFinite(limits.maxPixels) && limits.maxPixels > 0 && pixels > limits.maxPixels) {
    factor *= Math.sqrt(limits.maxPixels / pixels)
  }
  if (factor < 1) {
    canvasWidth = Math.max(1, Math.floor(canvasWidth * factor))
    canvasHeight = Math.max(1, Math.floor(canvasHeight * factor))
  }
  return { widthPx, heightPx, canvasWidth, canvasHeight }
}

/** Pin intrinsic size so <img> decodes at viewBox dimensions; strips width/height first */
export function pinSvgIntrinsicSize(svg: string, width: number, height: number): string {
  return svg.replace(/<svg\b[^>]*>/, (tag) => {
    const stripped = tag.replace(/\s(?:width|height)=(?:"[^"]*"|'[^']*')/g, '')
    return stripped.replace(/^<svg\b/, `<svg width="${width}" height="${height}"`)
  })
}

/**
 * Rasterize a rendered diagram for the docx export.
 * Returns null when it cannot be drawn (missing/invalid viewBox, invalid size,
 * undecodable SVG, or no 2d context); callers fall back to the diagram source
 * as code in that case.
 */
export async function diagramSvgToPng(
  svg: string,
  maxWidthPx: number,
  scale: number = DIAGRAM_RASTER_SCALE,
  limits: DiagramRasterLimits = DEFAULT_RASTER_LIMITS,
): Promise<NewImage | null> {
  const parsed = parseSvgViewBox(svg)
  if (!parsed) return null
  const raster = computeDiagramRasterSize(parsed.width, parsed.height, maxWidthPx, scale, limits)
  if (!raster) return null

  // pin the intrinsic size (mermaid emits width="100%") so <img> decodes at the
  // viewBox dimensions instead of the 300x150 SVG default
  const sized = pinSvgIntrinsicSize(svg, parsed.width, parsed.height)
  const url = URL.createObjectURL(new Blob([sized], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('svg decode failed'))
      img.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = raster.canvasWidth
    canvas.height = raster.canvasHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const dataUrl = canvas.toDataURL('image/png')
    const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
    if (!base64) return null
    return {
      base64,
      mime: 'image/png',
      widthPx: raster.widthPx,
      heightPx: raster.heightPx,
      align: 'center',
    }
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(url)
  }
}
