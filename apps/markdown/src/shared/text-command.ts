import type { TextEncoding } from './text-encoding'

/** Commands the shell's Text menu sends to the focused Text tab. */
export type TextTransformAction =
  | 'indent-spaces'
  | 'indent-tabs'
  | 'uppercase'
  | 'lowercase'
  | 'title-case'
  | 'trim-trailing'
  | 'sort-asc'
  | 'sort-desc'
  | 'dedupe'
  | 'duplicate-line'
  | 'delete-line'
  | 'move-line-up'
  | 'move-line-down'

export type TextCommand =
  | {
      type: 'encoding'
      encoding: TextEncoding
      bom: boolean
      /** convert keeps the text and changes the save encoding; reopen re-reads the bytes */
      mode: 'convert' | 'reopen'
    }
  | { type: 'eol'; eol: '\n' | '\r\n' | '\r' }
  | { type: 'transform'; action: TextTransformAction }
