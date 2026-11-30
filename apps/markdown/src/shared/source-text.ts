import { DEFAULT_TEXT_ENCODING, type TextEncoding } from './text-encoding'

/** BOM, line endings, encoding and trailing newline must survive a source-mode edit byte for byte. */
export interface SourceTextFormat {
  bom: boolean
  eol: '\n' | '\r\n' | '\r'
  trailingNewline: boolean
  encoding: TextEncoding
}

const BOM = '\uFEFF'

export function readSourceText(
  raw: string,
  encoding: TextEncoding = DEFAULT_TEXT_ENCODING,
): { text: string; format: SourceTextFormat } {
  const bom = raw.startsWith(BOM)
  const body = bom ? raw.slice(1) : raw
  // a lone \r (classic Mac) is a line terminator too
  const eol: SourceTextFormat['eol'] = body.includes('\r\n')
    ? '\r\n'
    : body.includes('\r')
      ? '\r'
      : '\n'
  const text = body.replace(/\r\n?/g, '\n')
  return {
    text,
    format: {
      bom,
      eol,
      trailingNewline: body === '' || body.endsWith('\n') || body.endsWith('\r'),
      encoding,
    },
  }
}

export function writeSourceText(text: string, format: SourceTextFormat): string {
  const normalized = text.replace(/\r\n/g, '\n')
  const body =
    format.eol === '\r\n'
      ? normalized.replace(/\n/g, '\r\n')
      : format.eol === '\r'
        ? normalized.replace(/\n/g, '\r')
        : normalized
  const trailing = format.eol === '\r' ? '\r' : format.eol
  const withEol =
    body === '' || body.endsWith(trailing)
      ? body
      : format.trailingNewline
        ? `${body}${format.eol}`
        : body
  return format.bom ? BOM + withEol : withEol
}
