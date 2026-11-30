import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'

const shellBuild = join(__dirname, '../build')

function readPng(relative: string) {
  return PNG.sync.read(readFileSync(join(shellBuild, relative)))
}

/** A full-bleed Windows-style icon has no transparent grid margin and no rounded-corner frame. */
describe('the app icon fills its canvas', () => {
  it('the 1024px source has no transparent pixel at all', () => {
    const png = readPng('icon.png')
    expect([png.width, png.height]).toEqual([1024, 1024])
    let transparent = 0
    for (let i = 3; i < png.data.length; i += 4) {
      if (png.data[i] !== 255) transparent++
    }
    expect(transparent, 'transparent pixels (grid margin or rounded corners)').toBe(0)
  })

  it('macOS and Linux use the same full-bleed artwork', () => {
    expect(readFileSync(join(shellBuild, 'icon-mac.png'))).toEqual(
      readFileSync(join(shellBuild, 'icon.png')),
    )
    const small = readPng('icons/16x16.png')
    for (let i = 3; i < small.data.length; i += 4) expect(small.data[i]).toBe(255)
  })

  it('keeps the six document colours in order', () => {
    const png = readPng('icon.png')
    const expected = [
      [0x32, 0x76, 0xcd], // Word
      [0x4f, 0xa1, 0x6b], // Excel
      [0xd3, 0x39, 0x22], // PPT
      [0x8b, 0x5c, 0xf6], // Markdown
      [0x64, 0x74, 0x8b], // Text
      [0xef, 0x44, 0x44], // PDF
    ]
    // y=80 sits above the white envelope fold, so every band is pure colour
    expected.forEach((colour, index) => {
      const x = Math.floor((index + 0.5) * (png.width / expected.length))
      const i = (80 * png.width + x) * 4
      expect([png.data[i], png.data[i + 1], png.data[i + 2]]).toEqual(colour)
    })
  })
})
