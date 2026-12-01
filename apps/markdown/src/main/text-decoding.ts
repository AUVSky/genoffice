import * as iconv from 'iconv-lite'
import type { ReadTextFileResult } from '../shared/ipc'
import {
  bomBytes,
  DEFAULT_TEXT_ENCODING,
  iconvName,
  type TextEncoding,
} from '../shared/text-encoding'

/** A few broken bytes in an otherwise valid UTF-8 log must not switch the whole file to GB18030. */
const UTF8_REPLACEMENT_TOLERANCE = 0.02

function stripBom(bytes: Buffer, encoding: TextEncoding): { body: Buffer; hadBom: boolean } {
  const prefix = Buffer.from(bomBytes(encoding))
  if (
    prefix.length > 0 &&
    bytes.length >= prefix.length &&
    bytes.subarray(0, prefix.length).equals(prefix)
  ) {
    return { body: bytes.subarray(prefix.length), hadBom: true }
  }
  return { body: bytes, hadBom: false }
}

/** UTF-16 without a BOM still shows a zero high byte in every ASCII code unit. */
function detectBomlessUtf16(bytes: Buffer): TextEncoding | null {
  if (bytes.length < 8) return null
  let evenZeros = 0
  let oddZeros = 0
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 0) {
      if (i % 2 === 0) evenZeros++
      else oddZeros++
    }
  }
  const zeroRatio = (evenZeros + oddZeros) / bytes.length
  if (zeroRatio < 0.15) return null
  if (oddZeros > evenZeros * 3 && oddZeros > bytes.length * 0.1) return 'utf-16le'
  if (evenZeros > oddZeros * 3 && evenZeros > bytes.length * 0.1) return 'utf-16be'
  return null
}

function replacementRatio(text: string): number {
  if (text.length === 0) return 0
  let replacements = 0
  for (const ch of text) if (ch === '\uFFFD') replacements++
  return replacements / text.length
}

/**
 * Decode a Text tab's bytes. No explicit encoding: trust a BOM, then a
 * BOM-less UTF-16 zero-byte pattern, then accept UTF-8 unless replacing the
 * invalid sequences would noticeably damage the text (which is when the file
 * is much more likely to be GB18030). The reader can always reopen with
 * another encoding.
 */
export function decodeTextBytes(
  bytes: Buffer,
  requested?: { encoding: TextEncoding; bom: boolean },
): ReadTextFileResult {
  if (requested) {
    const { body } = stripBom(bytes, requested.encoding)
    return {
      text: iconv.decode(body, iconvName(requested.encoding)),
      encoding: requested.encoding,
      bom: requested.bom,
    }
  }
  for (const encoding of ['utf-8', 'utf-16le', 'utf-16be'] as const) {
    const { body, hadBom } = stripBom(bytes, encoding)
    if (hadBom) {
      return { text: iconv.decode(body, iconvName(encoding)), encoding, bom: true }
    }
  }
  const utf16 = detectBomlessUtf16(bytes)
  if (utf16) {
    return { text: iconv.decode(bytes, iconvName(utf16)), encoding: utf16, bom: false }
  }
  const utf8 = iconv.decode(bytes, iconvName(DEFAULT_TEXT_ENCODING))
  if (replacementRatio(utf8) <= UTF8_REPLACEMENT_TOLERANCE) {
    return { text: utf8, encoding: DEFAULT_TEXT_ENCODING, bom: false }
  }
  return { text: iconv.decode(bytes, iconvName('gb18030')), encoding: 'gb18030', bom: false }
}
