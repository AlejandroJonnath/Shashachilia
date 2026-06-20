import { useEffect, useRef, forwardRef, useImperativeHandle, useCallback } from 'react'
import * as fabric from 'fabric'
import { useEditorStore } from '../store/useEditorStore'

export interface CanvasEditorHandle {
  undo: () => void
  redo: () => void
  exportImage: (format?: string) => Promise<string | null>
  generateThumbnail: () => Promise<string>
  getFabricJSON: () => string
  copyToClipboard: () => void
}

interface Props {
  imageDataUrl: string
  initialFabricJSON?: string
  width: number
  height: number
}

const CanvasEditor = forwardRef<CanvasEditorHandle, Props>(({ imageDataUrl, initialFabricJSON, width, height }, ref) => {
  const canvasEl = useRef<HTMLCanvasElement>(null)
  const bgImgRef = useRef<HTMLImageElement>(null)
  const fabricRef = useRef<fabric.Canvas | null>(null)
  const historyRef = useRef<string[]>([])
  const historyIndexRef = useRef<number>(-1)
  const isRestoringRef = useRef(false)
  const isMountedRef = useRef(false)

  const { activeTool, strokeColor, strokeWidth } = useEditorStore()
  const drawingObjRef = useRef<fabric.FabricObject | null>(null)
  const drawingStartRef = useRef<{ x: number; y: number } | null>(null)
  const isMouseDownRef = useRef(false)

  // ─── History ──────────────────────────────────────────────────────────────
  const saveHistory = useCallback(() => {
    if (!fabricRef.current || isRestoringRef.current) return
    const json = JSON.stringify(fabricRef.current.toJSON())
    historyRef.current = historyRef.current.slice(0, historyIndexRef.current + 1)
    historyRef.current.push(json)
    historyIndexRef.current = historyRef.current.length - 1
  }, [])

  const undo = useCallback(() => {
    if (historyIndexRef.current <= 0 || isRestoringRef.current) return
    isRestoringRef.current = true
    historyIndexRef.current--
    fabricRef.current?.loadFromJSON(JSON.parse(historyRef.current[historyIndexRef.current])).then(() => {
      fabricRef.current?.requestRenderAll()
      isRestoringRef.current = false
    })
  }, [])

  const redo = useCallback(() => {
    if (historyIndexRef.current >= historyRef.current.length - 1 || isRestoringRef.current) return
    isRestoringRef.current = true
    historyIndexRef.current++
    fabricRef.current?.loadFromJSON(JSON.parse(historyRef.current[historyIndexRef.current])).then(() => {
      fabricRef.current?.requestRenderAll()
      isRestoringRef.current = false
    })
  }, [])

  // ─── Export (composite: CSS bg img + fabric canvas annotations) ───────────
  const exportImage = useCallback(async (format = 'image/png') => {
    if (!fabricRef.current || width === 0 || height === 0) return null

    const loadImg = (src: string): Promise<HTMLImageElement> =>
      new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = src })

    const out = document.createElement('canvas')
    out.width = width
    out.height = height
    const ctx = out.getContext('2d')!

    // 1. Background image
    const bg = await loadImg(imageDataUrl)
    ctx.drawImage(bg, 0, 0, width, height)

    // 2. Fabric annotations (transparent background)
    const annUrl = fabricRef.current.toDataURL({ format: 'png', multiplier: 1 })
    const ann = await loadImg(annUrl)
    ctx.drawImage(ann, 0, 0, width, height)

    return out.toDataURL(format)
  }, [imageDataUrl, width, height])

  const copyToClipboard = useCallback(async () => {
    const dataUrl = await exportImage()
    if (!dataUrl) return
    const blob = await (await fetch(dataUrl)).blob()
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
  }, [exportImage])

  const generateThumbnail = useCallback(async () => {
    const dataUrl = await exportImage('image/jpeg')
    if (!dataUrl) return ''
    return new Promise<string>((resolve) => {
      const img = new Image()
      img.onload = () => {
        const c = document.createElement('canvas')
        const MAX = 320
        let w = img.naturalWidth
        let h = img.naturalHeight
        if (w > MAX || h > MAX) {
          if (w > h) { h = Math.round(h * (MAX / w)); w = MAX }
          else { w = Math.round(w * (MAX / h)); h = MAX }
        }
        c.width = w
        c.height = h
        const ctx = c.getContext('2d')!
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'medium'
        ctx.drawImage(img, 0, 0, w, h)
        resolve(c.toDataURL('image/jpeg', 0.6))
      }
      img.src = dataUrl
    })
  }, [exportImage])

  const getFabricJSON = useCallback(() => {
    if (!fabricRef.current) return '{}'
    return JSON.stringify(fabricRef.current.toJSON())
  }, [])

  useImperativeHandle(ref, () => ({ undo, redo, exportImage, copyToClipboard, generateThumbnail, getFabricJSON }))

  // ─── Init Fabric ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!canvasEl.current || width === 0 || height === 0) return
    isMountedRef.current = true

    const canvas = new fabric.Canvas(canvasEl.current, {
      width,
      height,
      selection: true,
      preserveObjectStacking: true,
      // Important: use CSS pixels, not device pixels
      enableRetinaScaling: false,
    })
    fabricRef.current = canvas

    const onAdded = () => { if (!isRestoringRef.current) saveHistory() }
    const onModified = () => { if (!isRestoringRef.current) saveHistory() }
    canvas.on('object:added', onAdded)
    canvas.on('object:modified', onModified)

    if (initialFabricJSON) {
      try {
        canvas.loadFromJSON(JSON.parse(initialFabricJSON)).then(() => {
          canvas.requestRenderAll()
          saveHistory()
        })
      } catch (e) {
        console.error('Failed to parse initial JSON', e)
        saveHistory()
      }
    } else {
      saveHistory()
    }

    return () => {
      isMountedRef.current = false
      canvas.off('object:added', onAdded)
      canvas.off('object:modified', onModified)
      canvas.dispose()
      fabricRef.current = null
      historyRef.current = []
      historyIndexRef.current = -1
    }
  }, [imageDataUrl, width, height, saveHistory])

  // ─── Tool switch ──────────────────────────────────────────────────────────
  const activeToolRef = useRef(activeTool)
  const strokeColorRef = useRef(strokeColor)
  const strokeWidthRef = useRef(strokeWidth)
  activeToolRef.current = activeTool
  strokeColorRef.current = strokeColor
  strokeWidthRef.current = strokeWidth

  useEffect(() => {
    const canvas = fabricRef.current
    if (!canvas) return

    canvas.off('mouse:down')
    canvas.off('mouse:move')
    canvas.off('mouse:up')
    canvas.isDrawingMode = false
    canvas.selection = false
    canvas.defaultCursor = 'crosshair'

    if (activeTool === 'select') {
      canvas.selection = true
      canvas.defaultCursor = 'default'
      canvas.getObjects().forEach((o) => { o.selectable = true; o.evented = true })
      canvas.requestRenderAll()
      return
    }

    if (activeTool === 'pen') {
      canvas.isDrawingMode = true
      const brush = new fabric.PencilBrush(canvas)
      brush.color = strokeColor
      brush.width = strokeWidth
      canvas.freeDrawingBrush = brush
      return
    }

    if (activeTool === 'highlighter') {
      canvas.isDrawingMode = true
      const brush = new fabric.PencilBrush(canvas)
      brush.color = hexToRgba(strokeColor, 0.35)
      brush.width = strokeWidth * 5
      canvas.freeDrawingBrush = brush
      return
    }

    // ── Pointer-based tools ─────────────────────────────────────────────────
    // Use offsetX/offsetY: reliable CSS-pixel coords relative to the canvas element
    const getPtr = (e: any) => ({
      x: e.offsetX,
      y: e.offsetY,
    })

    canvas.on('mouse:down', (opt) => {
      const ptr = getPtr(opt.e)
      drawingStartRef.current = { x: ptr.x, y: ptr.y }
      isMouseDownRef.current = true
      const tool = activeToolRef.current
      const color = strokeColorRef.current
      const sw = strokeWidthRef.current

      if (tool === 'rect') {
        const rect = new fabric.Rect({
          left: ptr.x, top: ptr.y,
          width: 0, height: 0,
          originX: 'left', originY: 'top',
          fill: 'transparent',
          stroke: color,
          strokeWidth: sw,
          strokeUniform: true,
          selectable: false, evented: false,
        })
        canvas.add(rect)
        drawingObjRef.current = rect

      } else if (tool === 'line') {
        const line = new fabric.Line([ptr.x, ptr.y, ptr.x, ptr.y], {
          originX: 'left', originY: 'top',
          stroke: color, strokeWidth: sw, strokeUniform: true,
          selectable: false, evented: false,
        })
        canvas.add(line)
        drawingObjRef.current = line

      } else if (tool === 'arrow') {
        const line = new fabric.Line([ptr.x, ptr.y, ptr.x, ptr.y], {
          originX: 'left', originY: 'top',
          stroke: color, strokeWidth: sw, strokeUniform: true,
          selectable: false, evented: false,
        })
        canvas.add(line)
        drawingObjRef.current = line

      } else if (tool === 'blur') {
        const rect = new fabric.Rect({
          left: ptr.x, top: ptr.y,
          width: 0, height: 0,
          originX: 'left', originY: 'top',
          fill: 'rgba(0,0,0,0.01)',
          stroke: 'rgba(255,255,255,0.7)',
          strokeWidth: 1,
          strokeDashArray: [6, 3],
          selectable: false, evented: false,
        })
        canvas.add(rect)
        drawingObjRef.current = rect

      } else if (tool === 'text') {
        // Handled on mouse:up
      }
    })

    canvas.on('mouse:move', (opt) => {
      if (!isMouseDownRef.current || !drawingObjRef.current || !drawingStartRef.current) return
      const ptr = getPtr(opt.e)
      const tool = activeToolRef.current
      const start = drawingStartRef.current

      if (tool === 'rect' || tool === 'blur') {
        const r = drawingObjRef.current as fabric.Rect
        r.set({
          left: Math.min(ptr.x, start.x),
          top: Math.min(ptr.y, start.y),
          width: Math.abs(ptr.x - start.x),
          height: Math.abs(ptr.y - start.y),
        })
        r.setCoords()
      } else if (tool === 'line' || tool === 'arrow') {
        const l = drawingObjRef.current as fabric.Line
        l.set({ x2: ptr.x, y2: ptr.y })
        l.setCoords()
      }
      canvas.requestRenderAll()
    })

    canvas.on('mouse:up', (opt) => {
      if (!isMouseDownRef.current) return
      isMouseDownRef.current = false
      const ptr = getPtr(opt.e)
      const tool = activeToolRef.current
      const color = strokeColorRef.current
      const sw = strokeWidthRef.current
      const start = drawingStartRef.current

      if (tool === 'arrow' && drawingObjRef.current && start) {
        const dx = ptr.x - start.x
        const dy = ptr.y - start.y
        const angle = Math.atan2(dy, dx) * (180 / Math.PI)
        const sz = Math.max(12, sw * 5)
        const head = new fabric.Triangle({
          left: ptr.x, top: ptr.y,
          width: sz, height: sz * 1.2,
          originX: 'center', originY: 'center',
          fill: color, angle: angle + 90,
          selectable: false, evented: false,
        })
        canvas.add(head)
      }

      if (tool === 'text' && start) {
        const txt = new fabric.IText('Escribe aquí', {
          left: start.x, top: start.y,
          originX: 'left', originY: 'top',
          fill: color,
          fontSize: Math.max(14, sw * 4),
          fontFamily: '"Segoe UI", Inter, sans-serif',
          editable: true,
        })
        canvas.add(txt)
        canvas.setActiveObject(txt)
        txt.enterEditing()
        txt.selectAll()
      }

      let skipSave = false
      if (tool === 'blur' && drawingObjRef.current) {
        const r = drawingObjRef.current as fabric.Rect
        if ((r.width ?? 0) > 5 && (r.height ?? 0) > 5) {
          applyPixelate(canvas, r, bgImgRef.current, width, height)
          skipSave = true
        } else {
          canvas.remove(r)
        }
      }

      drawingObjRef.current = null
      drawingStartRef.current = null
      if (!skipSave) saveHistory()
    })

    canvas.requestRenderAll()
  }, [activeTool, strokeColor, strokeWidth, saveHistory])

  // ─── Keyboard shortcuts ───────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && !e.shiftKey && e.key === 'z') { e.preventDefault(); undo() }
      if (e.ctrlKey && (e.key === 'y' || (e.shiftKey && e.key === 'Z'))) { e.preventDefault(); redo() }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const canvas = fabricRef.current
        if (!canvas) return
        const active = canvas.getActiveObject()
        if (active && !(active as fabric.IText).isEditing) {
          canvas.remove(active)
          saveHistory()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo, saveHistory])

  return (
    <div style={{ position: 'relative', width, height, display: 'inline-block', lineHeight: 0 }}>
      {/* CSS background image – guaranteed correct display, no Fabric DPR issues */}
      <img
        ref={bgImgRef}
        src={imageDataUrl}
        draggable={false}
        style={{
          position: 'absolute', inset: 0,
          width: '100%', height: '100%',
          objectFit: 'fill',
          pointerEvents: 'none', userSelect: 'none', display: 'block',
        }}
        alt="captura"
      />
      {/* Fabric canvas (transparent bg) for annotations */}
      <canvas ref={canvasEl} style={{ position: 'absolute', inset: 0 }} />
    </div>
  )
})

// ─── Helpers ─────────────────────────────────────────────────────────────────
function hexToRgba(hex: string, alpha: number) {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return `rgba(${r},${g},${b},${alpha})`
}

function applyPixelate(canvas: fabric.Canvas, rectObj: fabric.Rect, bgImgEl: HTMLImageElement | null, displayW: number, displayH: number) {
  if (!bgImgEl) return;
  const left = rectObj.left ?? 0
  const top = rectObj.top ?? 0
  const w = rectObj.width ?? 0
  const h = rectObj.height ?? 0
  canvas.remove(rectObj)

  const scaleX = bgImgEl.naturalWidth / displayW
  const scaleY = bgImgEl.naturalHeight / displayH

  const temp = document.createElement('canvas')
  temp.width = w; temp.height = h
  const ctx = temp.getContext('2d')!
  
  ctx.drawImage(
    bgImgEl, 
    left * scaleX, top * scaleY, w * scaleX, h * scaleY, 
    0, 0, w, h
  )

  const canvasEl = canvas.getElement()
  ctx.drawImage(canvasEl, left, top, w, h, 0, 0, w, h)

  const SCALE = 25 // Significantly increased to make the difference noticeable immediately
  const pw = Math.max(1, Math.floor(w / SCALE))
  const ph = Math.max(1, Math.floor(h / SCALE))
  const small = document.createElement('canvas')
  small.width = pw; small.height = ph
  small.getContext('2d')!.drawImage(temp, 0, 0, pw, ph)
  ctx.clearRect(0, 0, w, h)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(small, 0, 0, w, h)

  // Use JPEG to massively reduce base64 size, making Undo/Redo lightning fast
  fabric.FabricImage.fromURL(temp.toDataURL('image/jpeg', 0.4)).then((img) => {
    img.set({
      left, top,
      originX: 'left', originY: 'top',
      selectable: false, evented: false,
    })
    canvas.add(img)
    canvas.requestRenderAll()
  })
}

CanvasEditor.displayName = 'CanvasEditor'
export default CanvasEditor
