import { describe, expect, it } from 'vitest'
import { transformBlock } from '../src/renderer/source/text-transforms'

describe('text transforms', () => {
  it('converts leading indentation to spaces at four-column stops', () => {
    expect(transformBlock('\tone\n\t\ttwo\n  three\n', 'indent-spaces')).toBe(
      '    one\n        two\n  three\n',
    )
  })

  it('converts leading indentation to tabs', () => {
    expect(transformBlock('    one\n        two\n  three\n', 'indent-tabs')).toBe(
      '\tone\n\t\ttwo\n  three\n',
    )
    expect(transformBlock('   three\n', 'indent-tabs')).toBe('   three\n')
    expect(transformBlock('      six\n', 'indent-tabs')).toBe('\t  six\n')
  })

  it('changes case without touching line breaks', () => {
    expect(transformBlock('hello World\nsecond line\n', 'uppercase')).toBe(
      'HELLO WORLD\nSECOND LINE\n',
    )
    expect(transformBlock('HELLO World\n', 'lowercase')).toBe('hello world\n')
    expect(transformBlock('hello world\nfoo-bar\n', 'title-case')).toBe('Hello World\nFoo-bar\n')
  })

  it('trims trailing whitespace per line and leaves the rest alone', () => {
    expect(transformBlock('a  \nb\t\n c \n', 'trim-trailing')).toBe('a\nb\n c\n')
  })

  it('sorts complete lines and keeps the trailing newline', () => {
    expect(transformBlock('b\na\nc\n', 'sort-asc')).toBe('a\nb\nc\n')
    expect(transformBlock('b\na\nc\n', 'sort-desc')).toBe('c\nb\na\n')
    expect(transformBlock('b\na\nc', 'sort-asc')).toBe('a\nb\nc')
  })

  it('removes duplicate lines but keeps the first occurrence', () => {
    expect(transformBlock('b\na\nb\nc\na\n', 'dedupe')).toBe('b\na\nc\n')
  })

  it('leaves a single line without a newline untouched by trimming', () => {
    expect(transformBlock('   ', 'trim-trailing')).toBe('')
  })
})
