import { Buffer } from 'node:buffer'
import * as iconv from 'iconv-lite'
import { describe, expect, it } from 'vitest'
import { decodeTextBytes } from '../src/main/text-decoding'

describe('Text tab byte decoding', () => {
  it('decodes valid UTF-8, including Chinese', () => {
    const bytes = Buffer.from('第一行\nsecond line\n', 'utf8')
    expect(decodeTextBytes(bytes)).toEqual({
      text: '第一行\nsecond line\n',
      encoding: 'utf-8',
      bom: false,
    })
  })

  it('keeps UTF-8 when only a few trailing bytes are broken', () => {
    // a CI log: thousands of valid Chinese characters plus a handful of bad bytes
    const bytes = Buffer.concat([
      Buffer.from('Started by user 编译调试\n', 'utf8'),
      Buffer.from('x'.repeat(4000), 'utf8'),
      Buffer.from([0xff, 0x85]),
      Buffer.from('\n失败\n', 'utf8'),
    ])
    const decoded = decodeTextBytes(bytes)
    expect(decoded.encoding).toBe('utf-8')
    expect(decoded.text).toContain('编译调试')
    expect(decoded.text).toContain('失败')
    expect(decoded.text).toContain('\uFFFD')
  })

  it('falls back to GB18030 for legacy Chinese bytes', () => {
    const bytes = iconv.encode('中文测试\n第二行\n', 'gb18030')
    expect(decodeTextBytes(bytes)).toEqual({
      text: '中文测试\n第二行\n',
      encoding: 'gb18030',
      bom: false,
    })
  })

  it('honours a UTF-8 BOM', () => {
    const bytes = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('hello', 'utf8')])
    expect(decodeTextBytes(bytes)).toEqual({ text: 'hello', encoding: 'utf-8', bom: true })
  })

  it('detects BOM-less UTF-16 LE and BE', () => {
    const le = Buffer.from('hello world', 'utf16le')
    expect(decodeTextBytes(le)).toMatchObject({ text: 'hello world', encoding: 'utf-16le' })
    const be = iconv.encode('hello world', 'utf16-be')
    expect(decodeTextBytes(be)).toMatchObject({ text: 'hello world', encoding: 'utf-16be' })
  })

  it('lets an explicit encoding override detection', () => {
    const bytes = iconv.encode('中文\n', 'gb18030')
    expect(decodeTextBytes(bytes, { encoding: 'utf-8', bom: false }).encoding).toBe('utf-8')
    expect(decodeTextBytes(bytes, { encoding: 'gb18030', bom: false }).text).toBe('中文\n')
  })
})
