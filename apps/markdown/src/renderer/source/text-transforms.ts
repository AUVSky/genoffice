import type { TextTransformAction } from '../../shared/text-command'

/** Tab width used by the indentation conversions (Sublime/Notepad++ default). */
export const INDENT_WIDTH = 4

function splitLines(text: string): { lines: string[]; trailing: boolean } {
  const trailing = text.endsWith('\n')
  const lines = text.split('\n')
  if (trailing) lines.pop()
  return { lines, trailing }
}

function joinLines(lines: string[], trailing: boolean): string {
  return lines.join('\n') + (trailing ? '\n' : '')
}

function visualColumn(prefix: string, width: number): number {
  let column = 0
  for (const ch of prefix) {
    column = ch === '\t' ? column + (width - (column % width)) : column + 1
  }
  return column
}

function convertIndentLine(line: string, useTabs: boolean, width: number): string {
  const match = /^[ \t]*/.exec(line)
  const prefix = match?.[0] ?? ''
  if (prefix === '') return line
  const column = visualColumn(prefix, width)
  const tabs = Math.floor(column / width)
  const spaces = column % width
  const next = (useTabs ? '\t'.repeat(tabs) : ' '.repeat(tabs * width)) + ' '.repeat(spaces)
  return next + line.slice(prefix.length)
}

function titleCase(text: string): string {
  return text.replace(
    /(^|\s)(\p{L})/gu,
    (_match, lead: string, letter: string) => lead + letter.toUpperCase(),
  )
}

/**
 * Transform a block of complete lines. Line count is preserved for every
 * action except sort/dedupe, which are allowed to reorder or drop lines.
 */
export function transformBlock(text: string, action: TextTransformAction): string {
  switch (action) {
    case 'indent-spaces':
    case 'indent-tabs': {
      const useTabs = action === 'indent-tabs'
      const { lines, trailing } = splitLines(text)
      return joinLines(
        lines.map((line) => convertIndentLine(line, useTabs, INDENT_WIDTH)),
        trailing,
      )
    }
    case 'uppercase':
      return text.toUpperCase()
    case 'lowercase':
      return text.toLowerCase()
    case 'title-case':
      return titleCase(text)
    case 'trim-trailing':
      return text.replace(/[ \t]+$/gm, '')
    case 'sort-asc':
    case 'sort-desc': {
      const { lines, trailing } = splitLines(text)
      const descending = action === 'sort-desc'
      lines.sort((a, b) => (a === b ? 0 : a < b !== descending ? -1 : 1))
      return joinLines(lines, trailing)
    }
    case 'dedupe': {
      const { lines, trailing } = splitLines(text)
      return joinLines([...new Set(lines)], trailing)
    }
    default:
      return text
  }
}
