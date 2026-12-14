import { test, expect } from '@playwright/test'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { closeAndSaveVideo, launchShell } from './helpers'

/**
 * The Text tab must look like a plain text editor, not a pale tint: selecting
 * the caret's own line used to be invisible because CodeMirror's drawn
 * selection sits behind the opaque active-line background. The editor now
 * leaves selection to the browser, which paints it above that background and
 * recolours the ink.
 */
test.describe('Text tab selection', () => {
  test('the active line selects blue with white ink in light and dark themes', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'genoffice-text-selection-'))
    const file = join(dir, 'selection.txt')
    await writeFile(file, 'first line alpha\nsecond line beta\nthird line gamma\n')

    const launched = await launchShell({
      onboardingSeen: true,
      videoDir: 'text-selection',
      openFile: file,
    })
    try {
      const page = (await launched.app.windows()).find((p) => p.url().includes('://markdown/'))!
      await expect(page.locator('.source-editor .cm-content')).toBeVisible({ timeout: 30_000 })

      await page.evaluate(() => {
        document.documentElement.dataset.theme = 'light'
      })
      await page.locator('.cm-line').nth(1).click({ position: { x: 20, y: 8 } })
      await page.keyboard.press('Home')
      await page.keyboard.down('Shift')
      await page.keyboard.press('End')
      await page.keyboard.up('Shift')

      expect(await page.evaluate(() => window.getSelection()?.toString())).toBe('second line beta')
      const light = await page.evaluate(() => {
        const line = document.querySelector('.cm-line') as HTMLElement
        const style = getComputedStyle(line, '::selection')
        return { background: style.backgroundColor, ink: style.color }
      })
      expect(light).toEqual({ background: 'rgb(47, 111, 214)', ink: 'rgb(255, 255, 255)' })

      await page.evaluate(() => {
        document.documentElement.dataset.theme = 'dark'
      })
      const dark = await page.evaluate(() => {
        const line = document.querySelector('.cm-line') as HTMLElement
        const style = getComputedStyle(line, '::selection')
        return { background: style.backgroundColor, ink: style.color }
      })
      expect(dark).toEqual({ background: 'rgb(47, 95, 158)', ink: 'rgb(255, 255, 255)' })
    } finally {
      await closeAndSaveVideo(launched, 'text-selection')
    }
  })
})
