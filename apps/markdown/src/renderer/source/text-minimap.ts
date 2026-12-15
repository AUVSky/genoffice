import { EditorView, type ViewUpdate } from '@codemirror/view'

export interface MinimapController {
  update(update: ViewUpdate): void
  destroy(): void
}

/**
 * A small canvas overview of the document. The base image (one bar per
 * sampled line) is only redrawn when the text or theme changes; scrolling
 * just copies it and repaints the viewport rectangle.
 */
export function attachMinimap(view: EditorView, canvas: HTMLCanvasElement): MinimapController {
  const context = canvas.getContext('2d')
  const base = document.createElement('canvas')
  const baseContext = base.getContext('2d')
  if (!context || !baseContext) return { update() {}, destroy() {} }

  let dpr = 1
  let frame = 0
  let dragging = false
  let baseDirty = true

  const readColors = () => {
    const style = getComputedStyle(document.documentElement)
    return {
      ink: style.getPropertyValue('--text-muted').trim() || '#888888',
      accent: style.getPropertyValue('--text-selection-bg').trim() || '#2f6fd6',
    }
  }

  const schedule = () => {
    if (frame) return
    if (typeof requestAnimationFrame !== 'function') {
      draw()
      return
    }
    frame = requestAnimationFrame(() => {
      frame = 0
      draw()
    })
  }

  const resize = () => {
    const width = Math.max(1, Math.round(canvas.clientWidth))
    const height = Math.max(1, Math.round(canvas.clientHeight))
    const nextDpr = window.devicePixelRatio || 1
    const nextWidth = Math.round(width * nextDpr)
    const nextHeight = Math.round(height * nextDpr)
    if (canvas.width === nextWidth && canvas.height === nextHeight) return
    dpr = nextDpr
    canvas.width = nextWidth
    canvas.height = nextHeight
    base.width = nextWidth
    base.height = nextHeight
    baseDirty = true
    schedule()
  }

  const renderBase = () => {
    baseDirty = false
    baseContext.clearRect(0, 0, base.width, base.height)
    const doc = view.state.doc
    const lines = doc.lines
    const { ink } = readColors()
    baseContext.fillStyle = ink
    baseContext.globalAlpha = 0.55
    const rows = Math.max(1, Math.floor(base.height / dpr))
    const step = Math.max(1, Math.ceil(lines / rows))
    for (let number = 1; number <= lines; number += step) {
      const line = doc.line(number)
      const y = lines <= 1 ? 0 : ((number - 1) / (lines - 1)) * Math.max(0, base.height - dpr)
      const indent = line.text.length - line.text.trimStart().length
      const x = Math.min(indent / 40, 0.35) * base.width
      const length = Math.min(line.length, 160)
      const width = Math.max(dpr, (length / 160) * base.width * 0.9)
      baseContext.fillRect(x, y, Math.min(width, base.width - x), Math.max(1, dpr))
    }
    baseContext.globalAlpha = 1
  }

  const draw = () => {
    if (baseDirty) renderBase()
    context.clearRect(0, 0, canvas.width, canvas.height)
    context.drawImage(base, 0, 0)
    const scroller = view.scrollDOM
    const total = scroller.scrollHeight
    const visible = scroller.clientHeight
    if (total <= visible || total <= 0) return
    const { accent } = readColors()
    const height = Math.max(2 * dpr, (visible / total) * canvas.height)
    const top = Math.min(canvas.height - height, (scroller.scrollTop / total) * canvas.height)
    context.globalAlpha = 0.16
    context.fillStyle = accent
    context.fillRect(0, top, canvas.width, height)
    context.globalAlpha = 0.7
    context.strokeStyle = accent
    context.lineWidth = dpr
    context.strokeRect(
      dpr / 2,
      top + dpr / 2,
      Math.max(0, canvas.width - dpr),
      Math.max(0, height - dpr),
    )
    context.globalAlpha = 1
  }

  const scrollFromEvent = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()
    if (rect.height <= 0) return
    const ratio = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height))
    const scroller = view.scrollDOM
    const max = scroller.scrollHeight - scroller.clientHeight
    if (max <= 0) return
    scroller.scrollTop = ratio * max
  }

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return
    event.preventDefault()
    dragging = true
    canvas.setPointerCapture(event.pointerId)
    scrollFromEvent(event)
  }
  const onPointerMove = (event: PointerEvent) => {
    if (dragging) scrollFromEvent(event)
  }
  const onPointerUp = (event: PointerEvent) => {
    dragging = false
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
  }
  const onScroll = () => schedule()
  const onTheme = () => {
    baseDirty = true
    schedule()
  }

  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize)
  observer?.observe(canvas)
  const themeObserver = new MutationObserver(onTheme)
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme', 'data-doc-theme'],
  })
  view.scrollDOM.addEventListener('scroll', onScroll, { passive: true })
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerUp)

  resize()
  schedule()

  return {
    update(update) {
      if (update.docChanged) baseDirty = true
      if (update.docChanged || update.viewportChanged || update.geometryChanged) schedule()
    },
    destroy() {
      if (frame) cancelAnimationFrame(frame)
      observer?.disconnect()
      themeObserver.disconnect()
      view.scrollDOM.removeEventListener('scroll', onScroll)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerUp)
    },
  }
}
