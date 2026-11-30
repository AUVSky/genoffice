/**
 * The .txt/.json view is a flex row, so its CodeMirror host has to be the flex
 * item. jsdom computes no layout, but element.matches() is real selector
 * matching, so "does the rule the stylesheet actually ships still select the
 * node that carries the layout" is answerable here — and it is the whole bug.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { PlainTextEditor } from '../src/renderer/source/PlainTextEditor'
import {
  DEFAULT_TEXT_EDITOR_SETTINGS,
  type TextEditorSettings,
} from '../src/shared/text-editor-settings'

const styles = readFileSync(join(__dirname, '../src/renderer/styles.css'), 'utf8')

/** every rule that lays a `.source-editor` descendant out as a flex item */
function layoutSelectors(): string[] {
  return [...styles.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, , body]) => /\bflex\s*:\s*1\b/.test(body))
    .map(([, sel]) => sel.trim())
    .filter((sel) => sel.includes('.source-editor'))
}

function render(): { host: HTMLElement; unmount: () => void } {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  act(() =>
    root.render(
      createElement(
        'div',
        { className: 'source-editor' },
        createElement(PlainTextEditor, {
          initialText: '{"key": "value"}',
          mode: 'json',
          onChange: () => {},
          settings: { ...DEFAULT_TEXT_EDITOR_SETTINGS, showWhitespace: false },
          eol: '\n',
          bom: false,
        }),
      ),
    ),
  )
  const cm = container.querySelector('.cm-editor')
  expect(cm, 'CodeMirror mounted').not.toBeNull()
  // the node the layout rule has to reach: .cm-editor's own parent
  const host = cm!.parentElement as HTMLElement
  return { host, unmount: () => void act(() => root.unmount()) }
}

function renderText(
  initialText: string,
  props: Partial<TextEditorSettings> & { eol?: '\n' | '\r\n'; bom?: boolean },
): { container: HTMLElement; unmount: () => void } {
  const { eol = '\n', bom = false, ...overrides } = props
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  act(() =>
    root.render(
      createElement(PlainTextEditor, {
        initialText,
        mode: 'plain',
        onChange: () => {},
        settings: { ...DEFAULT_TEXT_EDITOR_SETTINGS, ...overrides },
        eol,
        bom,
      }),
    ),
  )
  return { container, unmount: () => void act(() => root.unmount()) }
}

describe('the .txt/.json source view fills its pane', () => {
  it('the CodeMirror host is the flex item the stylesheet actually targets', () => {
    const { host, unmount } = render()
    const matched = layoutSelectors().filter((sel) => host.matches(sel))
    expect(
      matched,
      `no flex:1 rule matches the CodeMirror host <${host.tagName.toLowerCase()} class="${host.className}">; ` +
        `the stylesheet only has ${JSON.stringify(layoutSelectors())}`,
    ).not.toHaveLength(0)
    unmount()
  })

  it('the host is a direct child of .source-editor, not nested under one', () => {
    const { host, unmount } = render()
    expect(host.parentElement?.className).toBe('source-editor')
    unmount()
  })
})

describe('the Text tab shows hidden characters', () => {
  it('marks spaces, line endings and the BOM when enabled', () => {
    const { container, unmount } = renderText('a b\nc\n', {
      showWhitespace: true,
      eol: '\n',
      bom: true,
    })
    expect(container.querySelectorAll('.cm-highlightSpace').length).toBeGreaterThan(0)
    expect([...container.querySelectorAll('.cm-eol-mark')].map((el) => el.textContent)).toEqual([
      'LF',
      'LF',
    ])
    expect(container.querySelector('.cm-bom-mark')?.textContent).toBe('BOM')
    unmount()
  })

  it('labels CRLF files with CRLF', () => {
    const { container, unmount } = renderText('a\nb\n', { eol: '\r\n' })
    expect([...container.querySelectorAll('.cm-eol-mark')].map((el) => el.textContent)).toEqual([
      'CRLF',
      'CRLF',
    ])
    unmount()
  })

  it('draws nothing when the toggle is off', () => {
    const { container, unmount } = renderText('a b\nc\n', {
      showWhitespace: false,
      bom: true,
    })
    expect(container.querySelectorAll('.cm-eol-mark')).toHaveLength(0)
    expect(container.querySelectorAll('.cm-highlightSpace')).toHaveLength(0)
    expect(container.querySelectorAll('.cm-bom-mark')).toHaveLength(0)
    unmount()
  })

  it('word wrap is the default and can be turned off', () => {
    const wrapped = renderText('a long line', { wordWrap: true })
    expect(wrapped.container.querySelector('.cm-content.cm-lineWrapping')).not.toBeNull()
    wrapped.unmount()

    const unwrapped = renderText('a long line', { wordWrap: false })
    expect(unwrapped.container.querySelector('.cm-content.cm-lineWrapping')).toBeNull()
    unwrapped.unmount()
  })
})
