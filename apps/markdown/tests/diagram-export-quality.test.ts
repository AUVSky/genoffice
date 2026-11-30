import { describe, expect, it } from 'vitest'
import {
  DEFAULT_DIAGRAM_EXPORT_QUALITY,
  DIAGRAM_EXPORT_QUALITY_KEY,
  DIAGRAM_EXPORT_QUALITIES,
  diagramExportScale,
  loadDiagramExportQuality,
  normalizeDiagramExportQuality,
  saveDiagramExportQuality,
} from '../src/shared/diagram-export-quality'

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

describe('diagram export quality', () => {
  it('offers three presets, all above the old 6x export', () => {
    expect(DIAGRAM_EXPORT_QUALITIES.map((option) => option.scale)).toEqual([8, 12, 16])
    for (const option of DIAGRAM_EXPORT_QUALITIES) expect(option.scale).toBeGreaterThan(6)
    expect(DEFAULT_DIAGRAM_EXPORT_QUALITY).toBe('high')
  })

  it('normalizes unknown values back to the default', () => {
    expect(normalizeDiagramExportQuality('ultra')).toBe('ultra')
    expect(normalizeDiagramExportQuality('standard')).toBe('standard')
    expect(normalizeDiagramExportQuality('4x')).toBe(DEFAULT_DIAGRAM_EXPORT_QUALITY)
    expect(normalizeDiagramExportQuality(undefined)).toBe(DEFAULT_DIAGRAM_EXPORT_QUALITY)
  })

  it('maps a preset to its raster scale', () => {
    expect(diagramExportScale('standard')).toBe(8)
    expect(diagramExportScale('high')).toBe(12)
    expect(diagramExportScale('ultra')).toBe(16)
  })

  it('round-trips through storage', () => {
    const storage = memoryStorage()
    saveDiagramExportQuality('ultra', storage)
    expect(storage.values.get(DIAGRAM_EXPORT_QUALITY_KEY)).toBe('ultra')
    expect(loadDiagramExportQuality(storage)).toBe('ultra')
  })
})
