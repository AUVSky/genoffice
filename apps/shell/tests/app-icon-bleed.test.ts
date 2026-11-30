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

  it('keeps the six document colours in the clean radial layout', () => {
    const png = readPng('icon.png')
    const samples: Array<[number, number, [number, number, number]]> = [
      [256, 200, [0x32, 0x76, 0xcd]], // Word, top-left
      [768, 200, [0x4f, 0xa1, 0x6b]], // Excel, top-right
      [900, 512, [0xd3, 0x39, 0x22]], // PPT, right
      [768, 824, [0x8b, 0x5c, 0xf6]], // Markdown, bottom-right
      [256, 824, [0x64, 0x74, 0x8b]], // Text, bottom-left
      [124, 512, [0xef, 0x44, 0x44]], // PDF, left
    ]
    for (const [x, y, colour] of samples) {
      const i = (y * png.width + x) * 4
      expect([png.data[i], png.data[i + 1], png.data[i + 2]], `${x},${y}`).toEqual(colour)
    }
  })

  it('leaves the old envelope fold positions as colour, not white lines', () => {
    const png = readPng('icon.png')
    for (const [x, y] of [
      [100, 220],
      [900, 220],
      [512, 750],
    ]) {
      const i = (y * png.width + x) * 4
      const [r, g, b] = [png.data[i], png.data[i + 1], png.data[i + 2]]
      expect(Math.min(r, g, b) > 230 && Math.max(r, g, b) - Math.min(r, g, b) < 20).toBe(false)
    }
  })
})
