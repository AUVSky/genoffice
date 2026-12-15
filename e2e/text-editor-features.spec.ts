import { test, expect } from '@playwright/test'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { closeAndSaveVideo, launchShell } from './helpers'

async function openTextFile(name: string, lines: string[]) {
  const dir = await mkdtemp(join(tmpdir(), 'genoffice-text-features-'))
  const file = join(dir, name)
  await writeFile(file, `${lines.join('\n')}\n`)
  const launched = await launchShell({
    onboardingSeen: true,
    videoDir: `text-features-${name}`,
    openFile: file,
  })
  const page = (await launched.app.windows()).find((p) => p.url().includes('://markdown/'))!
  await expect(page.locator('.source-editor .cm-content')).toBeVisible({ timeout: 30_000 })
  return { launched, page }
}

test.describe('Text tab editor features', () => {
  test('the toolbar entry is Text Settings and controls minimap and status bar', async () => {
    const { launched, page } = await openTextFile('settings.txt', ['one', 'two', 'three'])
    try {
      const settingsButton = page.locator('.text-toolbar button', { hasText: 'Text Settings' })
      await expect(settingsButton).toHaveCount(1)
      await settingsButton.click()

      const dialog = page.locator('.text-settings-dialog')
      await expect(dialog).toBeVisible()

      const minimap = dialog
        .locator('.text-settings-check', { hasText: /^Minimap$/ })
        .locator('input')
      await expect(minimap).toBeChecked()
      await minimap.uncheck()
      await expect(page.locator('.text-minimap')).toHaveCount(0)

      const statusBar = dialog
        .locator('.text-settings-check', { hasText: /^Show status bar$/ })
        .locator('input')
      await expect(statusBar).toBeChecked()
      await statusBar.uncheck()
      await expect(page.locator('.status-bar')).toHaveCount(0)

      await statusBar.check()
      await expect(page.locator('.status-bar')).toHaveCount(1)
      await minimap.check()
      await expect(page.locator('.text-minimap')).toHaveCount(1)
    } finally {
      await closeAndSaveVideo(launched, 'text-features-settings')
    }
  })

  test('multi-cursor edits every caret position', async () => {
    const { launched, page } = await openTextFile('multi.txt', [
      'alpha one',
      'alpha two',
      'alpha three',
    ])
    try {
      const content = page.locator('.source-editor .cm-content')
      await page.locator('.cm-line').nth(0).click({ position: { x: 20, y: 8 } })
      await page.keyboard.press('End')
      await page.keyboard.press('ControlOrMeta+Alt+ArrowDown')
      await expect(page.locator('.cm-multiCursor')).toHaveCount(1)

      await page.keyboard.type('X')
      await expect(content).toContainText('alpha oneX')
      await expect(content).toContainText('alpha twoX')
      await expect(content).not.toContainText('alpha threeX')

      await page.keyboard.press('Escape')
      await expect(page.locator('.cm-multiCursor')).toHaveCount(0)
    } finally {
      await closeAndSaveVideo(launched, 'text-features-multi')
    }
  })

  test('Alt+drag column selection marks every line', async () => {
    const { launched, page } = await openTextFile('columns.txt', [
      'alpha one',
      'alpha two',
      'alpha three',
      'alpha four',
    ])
    try {
      const boxes = []
      for (let i = 0; i < 3; i++) {
        boxes.push(await page.locator('.cm-line').nth(i).boundingBox())
      }
      const [first, , last] = boxes
      await page.keyboard.down('Alt')
      await page.mouse.move(first!.x + 10, first!.y + 8)
      await page.mouse.down()
      await page.mouse.move(last!.x + 80, last!.y + 8, { steps: 8 })
      await page.mouse.up()
      await page.keyboard.up('Alt')

      await expect(page.locator('.cm-multi-selection')).not.toHaveCount(0)
      await expect(page.locator('.cm-multiCursor')).not.toHaveCount(0)

      await page.keyboard.press('Escape')
      await expect(page.locator('.cm-multi-selection')).toHaveCount(0)
      await expect(page.locator('.cm-multiCursor')).toHaveCount(0)
    } finally {
      await closeAndSaveVideo(launched, 'text-features-columns')
    }
  })

  test('command palette runs commands and the minimap scrolls', async () => {
    const lines = Array.from(
      { length: 200 },
      (_, index) => `line ${index + 1} ${'x'.repeat(index % 20)}`,
    )
    const { launched, page } = await openTextFile('palette.txt', lines)
    try {
      const scroller = page.locator('.cm-scroller')
      await expect(page.locator('.text-minimap')).toHaveCount(1)

      await page.locator('.source-editor .cm-content').click()
      await page.keyboard.press('ControlOrMeta+Shift+p')
      const palette = page.locator('.text-palette')
      await expect(palette).toBeVisible()
      const input = page.locator('.text-palette-input')
      await expect(input).toBeFocused()

      // the palette can turn the minimap off and back on
      await input.fill('minimap')
      await expect(page.locator('.text-palette-item')).toHaveCount(1)
      await expect(page.locator('.text-palette-item').first()).toContainText(/minimap/i)
      await page.keyboard.press('Enter')
      await expect(palette).toHaveCount(0)
      await expect(page.locator('.text-minimap')).toHaveCount(0)

      await page.keyboard.press('ControlOrMeta+Shift+p')
      await page.locator('.text-palette-input').fill('minimap')
      await expect(page.locator('.text-palette-item')).toHaveCount(1)
      await page.keyboard.press('Enter')
      await expect(page.locator('.text-minimap')).toHaveCount(1)

      // clicking the minimap moves the document viewport
      const box = await page.locator('.text-minimap').boundingBox()
      await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height * 0.75)
      await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)

      // Escape closes the palette
      await page.keyboard.press('ControlOrMeta+Shift+p')
      await page.keyboard.press('Escape')
      await expect(palette).toHaveCount(0)
    } finally {
      await closeAndSaveVideo(launched, 'text-features-palette')
    }
  })
})
