/**
 * Text encodings the Text tab can read and write. The labels are product
 * names, not translated UI copy; the status bar and the Encoding menu show the
 * same string in every locale.
 */
export type TextEncoding =
  | 'utf-8'
  | 'utf-16le'
  | 'utf-16be'
  | 'gb18030'
  | 'big5'
  | 'shift_jis'
  | 'windows-1252'
  | 'iso-8859-1'

export interface TextEncodingOption {
  encoding: TextEncoding
  /** whether a BOM is written (and expected when re-reading) */
  bom: boolean
  label: string
}

/**
 * UTF-8 appears twice: the reader may want a BOM-free file even when the file
 * arrived with one, and Windows Notepad's "UTF-8 with BOM" is a separate choice.
 */
export const TEXT_ENCODINGS: readonly TextEncodingOption[] = [
  { encoding: 'utf-8', bom: false, label: 'UTF-8' },
  { encoding: 'utf-8', bom: true, label: 'UTF-8 BOM' },
  { encoding: 'utf-16le', bom: true, label: 'UTF-16 LE' },
  { encoding: 'utf-16be', bom: true, label: 'UTF-16 BE' },
  { encoding: 'gb18030', bom: false, label: 'GB18030' },
  { encoding: 'big5', bom: false, label: 'Big5' },
  { encoding: 'shift_jis', bom: false, label: 'Shift-JIS' },
  { encoding: 'windows-1252', bom: false, label: 'Windows-1252' },
  { encoding: 'iso-8859-1', bom: false, label: 'ISO-8859-1' },
]

export const DEFAULT_TEXT_ENCODING: TextEncoding = 'utf-8'

export function isTextEncoding(value: unknown): value is TextEncoding {
  return typeof value === 'string' && TEXT_ENCODINGS.some((option) => option.encoding === value)
}

export function textEncodingLabel(encoding: TextEncoding, bom: boolean): string {
  const base =
    TEXT_ENCODINGS.find((option) => option.encoding === encoding && option.bom === bom)?.label ??
    TEXT_ENCODINGS.find((option) => option.encoding === encoding)?.label ??
    encoding
  return base
}

/** BOM bytes a file of this encoding may start with (empty for legacy code pages). */
export function bomBytes(encoding: TextEncoding): Uint8Array {
  switch (encoding) {
    case 'utf-8':
      return new Uint8Array([0xef, 0xbb, 0xbf])
    case 'utf-16le':
      return new Uint8Array([0xff, 0xfe])
    case 'utf-16be':
      return new Uint8Array([0xfe, 0xff])
    default:
      return new Uint8Array()
  }
}

/** iconv-lite's spelling for each id */
export function iconvName(encoding: TextEncoding): string {
  switch (encoding) {
    case 'utf-16le':
      return 'utf16-le'
    case 'utf-16be':
      return 'utf16-be'
    case 'shift_jis':
      return 'shiftjis'
    default:
      return encoding
  }
}
