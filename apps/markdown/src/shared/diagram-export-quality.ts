/** PNG raster presets for one diagram export. All are above the DOCX raster (2x). */
export type DiagramExportQuality = 'standard' | 'high' | 'ultra'

export interface DiagramExportQualityOption {
  id: DiagramExportQuality
  /** canvas pixels per viewBox pixel */
  scale: number
}

export const DIAGRAM_EXPORT_QUALITIES: readonly DiagramExportQualityOption[] = [
  { id: 'standard', scale: 8 },
  { id: 'high', scale: 12 },
  { id: 'ultra', scale: 16 },
]

export const DEFAULT_DIAGRAM_EXPORT_QUALITY: DiagramExportQuality = 'high'
export const DIAGRAM_EXPORT_QUALITY_KEY = 'mdapp.diagramExportQuality'

export function normalizeDiagramExportQuality(value: unknown): DiagramExportQuality {
  return DIAGRAM_EXPORT_QUALITIES.some((option) => option.id === value)
    ? (value as DiagramExportQuality)
    : DEFAULT_DIAGRAM_EXPORT_QUALITY
}

export function diagramExportScale(quality: DiagramExportQuality): number {
  return (
    DIAGRAM_EXPORT_QUALITIES.find((option) => option.id === quality)?.scale ??
    DIAGRAM_EXPORT_QUALITIES.find((option) => option.id === DEFAULT_DIAGRAM_EXPORT_QUALITY)!.scale
  )
}

type QualityStorage = Pick<Storage, 'getItem' | 'setItem'>

function storageOrNull(storage?: QualityStorage): QualityStorage | null {
  if (storage) return storage
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function loadDiagramExportQuality(storage?: QualityStorage): DiagramExportQuality {
  const store = storageOrNull(storage)
  if (!store) return DEFAULT_DIAGRAM_EXPORT_QUALITY
  try {
    return normalizeDiagramExportQuality(store.getItem(DIAGRAM_EXPORT_QUALITY_KEY))
  } catch {
    return DEFAULT_DIAGRAM_EXPORT_QUALITY
  }
}

const listeners = new Set<(quality: DiagramExportQuality) => void>()

/** Every diagram block on the page follows one preference. */
export function subscribeDiagramExportQuality(
  listener: (quality: DiagramExportQuality) => void,
): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function saveDiagramExportQuality(
  quality: DiagramExportQuality,
  storage?: QualityStorage,
): void {
  const store = storageOrNull(storage)
  if (store) {
    try {
      store.setItem(DIAGRAM_EXPORT_QUALITY_KEY, quality)
    } catch {
      // the choice still applies for this session
    }
  }
  for (const listener of listeners) listener(quality)
}
