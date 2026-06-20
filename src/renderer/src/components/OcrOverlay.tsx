import { useEffect, useState } from 'react'
import { Loader2, X, Copy, Check } from 'lucide-react'

interface OcrLine {
  text: string
  bbox: { x0: number; y0: number; x1: number; y1: number }
}

interface Props {
  imageDataUrl: string | null
  naturalWidth: number
  naturalHeight: number
  displayWidth: number
  displayHeight: number
  onClose: () => void
}

export default function OcrOverlay({
  imageDataUrl,
  naturalWidth,
  naturalHeight,
  displayWidth,
  displayHeight,
  onClose,
}: Props) {
  const [lines, setLines] = useState<OcrLine[]>([])
  const [isProcessing, setIsProcessing] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!imageDataUrl) return
    setIsProcessing(true)
    setLines([])
    setError(null)

    window.api
      .recognizeText(imageDataUrl)
      .then((result) => setLines(result))
      .catch((e: any) => setError(e.message || 'Error al extraer texto'))
      .finally(() => setIsProcessing(false))
  }, [imageDataUrl])

  const scaleX = naturalWidth > 0 ? displayWidth / naturalWidth : 1
  const scaleY = naturalHeight > 0 ? displayHeight / naturalHeight : 1

  const allText = lines.map((l) => l.text).join('\n')

  const handleCopyAll = () => {
    navigator.clipboard.writeText(allText)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (!imageDataUrl) return null

  return (
    <div className="absolute inset-0 z-50 rounded overflow-hidden" style={{ pointerEvents: 'none' }}>

      {/* Dark overlay as an SVG mask — text areas are "holes" that show the original image */}
      {!isProcessing && !error && lines.length > 0 && (
        <svg
          width={displayWidth}
          height={displayHeight}
          style={{ position: 'absolute', inset: 0 }}
        >
          <defs>
            <mask id="text-mask">
              {/* White = show dark overlay; Black = transparent (show image through) */}
              <rect width={displayWidth} height={displayHeight} fill="white" />
              {lines.map((line, i) => {
                const x = line.bbox.x0 * scaleX - 2
                const y = line.bbox.y0 * scaleY - 2
                const w = (line.bbox.x1 - line.bbox.x0) * scaleX + 4
                const h = (line.bbox.y1 - line.bbox.y0) * scaleY + 4
                return <rect key={i} x={x} y={y} width={w} height={h} fill="black" rx="3" />
              })}
            </mask>
          </defs>
          {/* Dark overlay with holes cut at text positions */}
          <rect
            width={displayWidth}
            height={displayHeight}
            fill="rgba(0,0,0,0.62)"
            mask="url(#text-mask)"
          />
          {/* Subtle blue border around each text region */}
          {lines.map((line, i) => {
            const x = line.bbox.x0 * scaleX - 2
            const y = line.bbox.y0 * scaleY - 2
            const w = (line.bbox.x1 - line.bbox.x0) * scaleX + 4
            const h = (line.bbox.y1 - line.bbox.y0) * scaleY + 4
            return (
              <rect
                key={i}
                x={x} y={y} width={w} height={h}
                fill="rgba(59,130,246,0.08)"
                stroke="rgba(59,130,246,0.55)"
                strokeWidth="1"
                rx="3"
              />
            )
          })}
        </svg>
      )}

      {/* Invisible but selectable text divs positioned over each line */}
      {!isProcessing && !error && lines.map((line, i) => {
        const left = line.bbox.x0 * scaleX - 2
        const top = line.bbox.y0 * scaleY - 2
        const width = (line.bbox.x1 - line.bbox.x0) * scaleX + 4
        const height = (line.bbox.y1 - line.bbox.y0) * scaleY + 4
        const fontSize = Math.max(9, height * 0.72)

        return (
          <div
            key={i}
            className="absolute ocr-text-line"
            style={{
              left, top, width, height,
              fontSize,
              lineHeight: `${height}px`,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              userSelect: 'text',
              cursor: 'text',
              pointerEvents: 'all',
              color: 'transparent', // invisible — image text shows through the SVG hole
              padding: '0 2px',
              boxSizing: 'border-box',
            }}
          >
            {line.text}
          </div>
        )
      })}

      {/* Loading spinner */}
      {isProcessing && (
        <div className="absolute inset-0 flex flex-col items-center justify-center" style={{ pointerEvents: 'none', backgroundColor: 'rgba(0,0,0,0.55)' }}>
          <Loader2 className="animate-spin text-blue-400 mb-3" size={52} />
          <p className="text-white font-semibold text-sm drop-shadow-lg">Extrayendo texto...</p>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.55)' }}>
          <div className="bg-red-600/90 text-white px-5 py-4 rounded-xl shadow-2xl text-sm max-w-sm text-center">
            <p className="font-bold mb-1">Error OCR</p>
            <p>{error}</p>
          </div>
        </div>
      )}

      {/* No text found */}
      {!isProcessing && !error && lines.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center" style={{ backgroundColor: 'rgba(0,0,0,0.55)' }}>
          <div className="bg-gray-900/90 text-gray-300 px-5 py-4 rounded-xl shadow-2xl text-sm text-center">
            <p className="font-bold text-white mb-1">No se encontró texto</p>
            <p>Tesseract no detectó texto legible en esta imagen.</p>
          </div>
        </div>
      )}

      {/* Controls — always on top */}
      {!isProcessing && (
        <div className="absolute top-3 right-3 flex gap-2 z-[60]" style={{ pointerEvents: 'all' }}>
          {!error && allText && (
            <button
              onClick={handleCopyAll}
              className="flex items-center gap-1.5 bg-gray-900/90 text-white px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-blue-600 transition shadow-xl cursor-pointer"
            >
              {copied ? <Check size={14} className="text-green-400" /> : <Copy size={14} />}
              {copied ? 'Copiado' : 'Copiar todo'}
            </button>
          )}
          <button
            onClick={onClose}
            className="bg-gray-900/90 text-white p-2 rounded-lg hover:bg-red-500 transition shadow-xl cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  )
}
