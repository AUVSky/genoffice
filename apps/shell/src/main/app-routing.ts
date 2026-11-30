import type { DocumentTabKind } from '../shared/tabs-api'

// shared by the open route, the open-dialog filter and the rename gate so they cannot drift
// .odt/.odp (and the .ott/.ots/.otp templates), legacy Word .doc/.dot, PowerPoint .ppt
// and .hwp/.hwpx open through the docs/slides/sheets import filters (converted copies)
const DOCX_RE = /\.(docx|doc|dot|odt|ott|hwpx|hwp)$/i
const XLSX_RE = /\.(xlsx|xlsm|xls|csv|tsv|ods|ots)$/i
const PPTX_RE = /\.(pptx|ppt|odp|otp)$/i
const PDF_RE = /\.pdf$/i

const PLAIN_TEXT_RE = /\.txt$/i
const MARKDOWN_RE = /\.(md|markdown|json)$/i

/** every extension that opens in a text surface (plain text or Markdown source) */
const TEXT_RE = /\.(md|markdown|txt|json)$/i

export { DOCX_RE, XLSX_RE, PPTX_RE, PDF_RE, PLAIN_TEXT_RE, MARKDOWN_RE, TEXT_RE }

export function appForPath(path: string): DocumentTabKind | undefined {
  if (DOCX_RE.test(path)) return 'docs'
  if (XLSX_RE.test(path)) return 'sheets'
  if (PPTX_RE.test(path)) return 'slides'
  if (PDF_RE.test(path)) return 'pdf'
  if (PLAIN_TEXT_RE.test(path)) return 'text'
  if (MARKDOWN_RE.test(path)) return 'markdown'
  return undefined
}

/** A legal name in an extension no app routes to would turn an openable file into an unopenable one. */
export function renameStaysInApp(from: string, newName: string): boolean {
  const current = appForPath(from)
  if (!current) return true
  return appForPath(newName) === current
}
