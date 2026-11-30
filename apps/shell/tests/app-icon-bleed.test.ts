import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'

const shellBuild = join(__dirname, '../build')

function readPng(relative: string) {
  return PNG.sync.read(readFileSync(join(shellBuild, relative)))
}

function alphaAt(png: PNG, x: number, y: number): number {
  return png.data[(y * png.width + x) * 4 + 3]
}

/** The chosen app icon: a rounded six-sector tile with a thin border. */
describe('the app icon is a rounded six-sector tile', () => {
  it('has transparent rounded corners and an opaque body', () => {
    const png = readPng('icon.png')
    expect([png.width, png.height]).toEqual([1024, 1024])
    expect(alphaAt(png, 0, 0)).toBe(0)
    expect(alphaAt(png, 1023, 1023)).toBe(0)
    expect(alphaAt(png, 512, 512)).toBe(255)
    expect(alphaAt(png, 512, 2)).toBe(255)
  })

  it('macOS and Linux use the same artwork', () => {
    expect(readFileSync(join(shellBuild, 'icon-mac.png'))).toEqual(
      readFileSync(join(shellBuild, 'icon.png')),
    )
    const small = readPng('icons/16x16.png')
    expect(alphaAt(small, 8, 8)).toBe(255)
  })

  it('keeps the six document colour sectors in staggered order', () => {
    const png = readPng('icon.png')
    const samples: Array<[number, number, [number, number, number]]> = [
      [256, 200, [0x32, 0x76, 0xcd]], // Word, top-left
      [768, 200, [0x4f, 0xa1, 0x6b]], // Excel, top-right
      [900, 512, [0xd3, 0x39, 0x22]], // PPT, right
      [768, 824, [0x8b, 0x5c, 0xf6]], // Markdown, bottom-right
      [256, 824, [0xef, 0x44, 0x44]], // PDF, bottom-left
      [124, 512, [0x64, 0x74, 0x8b]], // Text, left
    ]
    for (const [x, y, colour] of samples) {
      const i = (y * png.width + x) * 4
      expect([png.data[i], png.data[i + 1], png.data[i + 2]], `${x},${y}`).toEqual(colour)
    }
  })

  it('does not draw white rays along the sector boundaries', () => {
    const png = readPng('icon.png')
    for (const [x, y] of [
      [512, 112], // -90°
      [166, 312], // -150°
      [858, 312], // -30°
      [858, 712], // 30°
      [512, 912], // 90°
      [166, 712], // 150°
    ]) {
      const i = (y * png.width + x) * 4
      const [r, g, b] = [png.data[i], png.data[i + 1], png.data[i + 2]]
      expect(Math.min(r, g, b) > 230 && Math.max(r, g, b) - Math.min(r, g, b) < 20).toBe(false)
    }
  })
})
