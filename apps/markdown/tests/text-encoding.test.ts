import { describe, expect, it } from 'vitest'
import { readSourceText } from '../src/shared/source-text'
import { isTextEncoding, textEncodingLabel, TEXT_ENCODINGS } from '../src/shared/text-encoding'

describe('text encodings', () => {
  it('offers UTF-8 with and without a BOM plus the common legacy pages', () => {
    expect(TEXT_ENCODINGS.map((option) => option.label)).toEqual([
      'UTF-8',
      'UTF-8 BOM',
      'UTF-16 LE',
      'UTF-16 BE',
      'GB18030',
      'Big5',
      'Shift-JIS',
      'Windows-1252',
      'ISO-8859-1',
    ])
  })

  it('labels the status bar encoding, including the BOM intent', () => {
    expect(textEncodingLabel('utf-8', false)).toBe('UTF-8')
    expect(textEncodingLabel('utf-8', true)).toBe('UTF-8 BOM')
    expect(textEncodingLabel('gb18030', false)).toBe('GB18030')
    expect(textEncodingLabel('utf-16le', true)).toBe('UTF-16 LE')
  })

  it('accepts only the supported ids', () => {
    expect(isTextEncoding('gb18030')).toBe(true)
    expect(isTextEncoding('big5')).toBe(true)
    expect(isTextEncoding('utf-7')).toBe(false)
    expect(isTextEncoding(undefined)).toBe(false)
  })

  it('carries the encoding through readSourceText', () => {
    const { format } = readSourceText('a\r\n', 'gb18030')
    expect(format.encoding).toBe('gb18030')
    expect(format.eol).toBe('\r\n')
  })
})
