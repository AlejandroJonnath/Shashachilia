import React, { useEffect, useState, useRef } from 'react'

export default function Overlay() {
  const [imageSrc, setImageSrc] = useState<string | null>(null)
  const [isSelecting, setIsSelecting] = useState(false)
  const [startPos, setStartPos] = useState({ x: 0, y: 0 })
  const [currentPos, setCurrentPos] = useState({ x: 0, y: 0 })
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    window.api.onCaptureSource((src) => {
      setImageSrc(src)
    })

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        window.api.closeOverlay()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsSelecting(true)
    setStartPos({ x: e.clientX, y: e.clientY })
    setCurrentPos({ x: e.clientX, y: e.clientY })
  }

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isSelecting) return
    setCurrentPos({ x: e.clientX, y: e.clientY })
  }

  const handleMouseUp = () => {
    if (!isSelecting || !imageSrc || !canvasRef.current) return
    setIsSelecting(false)

    const x = Math.min(startPos.x, currentPos.x)
    const y = Math.min(startPos.y, currentPos.y)
    const width = Math.abs(currentPos.x - startPos.x)
    const height = Math.abs(currentPos.y - startPos.y)

    if (width < 10 || height < 10) {
      // Just close if selection is too small
      window.api.closeOverlay()
      return
    }

    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const img = new Image()
    img.onload = () => {
      // The image might be scaled differently depending on DPI, so we map coordinates correctly
      // But for simplicity, assuming 1:1 for now. If DPI scaling is needed, scale x/y/width/height by devicePixelRatio
      const dpr = window.devicePixelRatio || 1
      
      canvas.width = width * dpr
      canvas.height = height * dpr
      
      ctx.drawImage(
        img, 
        x * dpr, y * dpr, width * dpr, height * dpr, // Source
        0, 0, width * dpr, height * dpr // Destination
      )
      
      const dataUrl = canvas.toDataURL('image/png')
      window.api.captureCropped(dataUrl)
    }
    img.src = imageSrc
  }

  if (!imageSrc) return null

  const selX = Math.min(startPos.x, currentPos.x)
  const selY = Math.min(startPos.y, currentPos.y)
  const selW = Math.abs(currentPos.x - startPos.x)
  const selH = Math.abs(currentPos.y - startPos.y)

  return (
    <div 
      className="w-screen h-screen cursor-crosshair relative overflow-hidden select-none"
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      <img 
        src={imageSrc} 
        className="w-full h-full object-fill pointer-events-none"
        alt="Screen capture"
      />
      
      {!isSelecting && <div className="absolute inset-0 bg-black/40 pointer-events-none" />}
      
      {isSelecting && (
        <div 
          className="absolute border border-blue-400 pointer-events-none shadow-[0_0_0_9999px_rgba(0,0,0,0.4)]"
          style={{
            left: selX,
            top: selY,
            width: selW,
            height: selH,
          }}
        />
      )}

      <canvas ref={canvasRef} className="hidden" />
    </div>
  )
}
