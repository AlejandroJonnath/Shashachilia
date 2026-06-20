import { useEffect, useRef, useState, useCallback } from 'react'
import CanvasEditor, { CanvasEditorHandle } from './components/CanvasEditor'
import TopBar from './components/TopBar'
import SideToolbar from './components/SideToolbar'
import OcrOverlay from './components/OcrOverlay'
import SettingsModal from './components/SettingsModal'
import { Camera, Trash2, X, Copy, Check, Settings, Clock } from 'lucide-react'
import { supabase } from './lib/supabase'
// @ts-expect-error vite asset import
import logoImg from '../../../resources/logo.png?asset'

const TOPBAR_H = 48     // px – height of the fixed top bar
const SIDE_W = 68       // px – approximate width of the side toolbar
const PADDING = 16      // px – breathing room around the canvas

function computeCanvasSize(imgW: number, imgH: number, winW: number, winH: number) {
  const maxW = winW - SIDE_W - PADDING * 2
  const maxH = winH - TOPBAR_H - PADDING * 2
  const scale = Math.min(1, maxW / imgW, maxH / imgH)
  return {
    width: Math.max(1, Math.floor(imgW * scale)),
    height: Math.max(1, Math.floor(imgH * scale)),
  }
}

interface HistoryItemMeta {
  id: string
  date: number
  thumbnailDataUrl: string
}

function App(): React.JSX.Element {
  const [capturedImage, setCapturedImage] = useState<string | null>(null)
  const [initialFabricJSON, setInitialFabricJSON] = useState<string | undefined>()
  const [currentHistoryId, setCurrentHistoryId] = useState<string | undefined>()
  const [historyList, setHistoryList] = useState<HistoryItemMeta[]>([])

  const [isOcrOpen, setIsOcrOpen] = useState(false)
  const [ocrImage, setOcrImage] = useState<string | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null)
  const [copiedUploadUrl, setCopiedUploadUrl] = useState(false)
  
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [currentShortcut, setCurrentShortcut] = useState('Ctrl + Shift + S')

  const [imageNaturalSize, setImageNaturalSize] = useState({ w: 0, h: 0 })
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 })
  const [zoom, setZoom] = useState(1)
  const editorRef = useRef<CanvasEditorHandle>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  // ─── Load history list and settings on start ──────────────────────────────
  useEffect(() => {
    window.api.history.list().then(setHistoryList)
    window.api.settings.get().then(res => {
      if (res && res.shortcut) {
        setCurrentShortcut(res.shortcut.replace('CommandOrControl', 'Ctrl'))
      }
    })
  }, [])

  // ─── Zoom with Ctrl + Wheel ────────────────────────────────────────────────────
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return
      e.preventDefault()
      const delta = e.deltaY > 0 ? -0.1 : 0.1
      setZoom(prev => Math.min(5, Math.max(0.2, parseFloat((prev + delta).toFixed(2)))))
    }
    container.addEventListener('wheel', handleWheel, { passive: false })
    return () => container.removeEventListener('wheel', handleWheel)
  }, [capturedImage])

  // ─── Recalculate canvas size when window resizes ──────────────────────────────
  useEffect(() => {
    if (imageNaturalSize.w === 0 || imageNaturalSize.h === 0) return
    const update = () => {
      setCanvasSize(computeCanvasSize(imageNaturalSize.w, imageNaturalSize.h, window.innerWidth, window.innerHeight))
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [imageNaturalSize])

  // ─── Listen for captured images from main process ─────────────────────────────
  useEffect(() => {
    window.api.onLoadImage((dataUrl) => {
      const img = new Image()
      img.onload = () => {
        const nw = img.naturalWidth
        const nh = img.naturalHeight
        setImageNaturalSize({ w: nw, h: nh })
        setCanvasSize(computeCanvasSize(nw, nh, window.innerWidth, window.innerHeight))
        setInitialFabricJSON(undefined)
        setCurrentHistoryId(undefined)
        setZoom(1) // reset zoom on new capture
        setCapturedImage(dataUrl)
      }
      img.src = dataUrl
    })
  }, [])

  // ─── Actions ──────────────────────────────────────────────────────────────
  const handleSave = useCallback(async () => {
    const dataUrl = await editorRef.current?.exportImage('image/png')
    if (!dataUrl) return
    await window.api.saveImage(dataUrl, `shashachilia-${Date.now()}`)
  }, [])

  const handleCopy = useCallback(async () => {
    const dataUrl = await editorRef.current?.exportImage('image/png')
    if (!dataUrl) return
    window.api.copyImage(dataUrl)
  }, [])

  const handlePrint = useCallback(async () => {
    const dataUrl = await editorRef.current?.exportImage('image/png')
    if (!dataUrl) return
    window.api.printImage(dataUrl)
  }, [])

  const handleHome = async () => {
    if (editorRef.current && capturedImage) {
      try {
        const fabricJSON = editorRef.current.getFabricJSON()
        const thumbnailDataUrl = await editorRef.current.generateThumbnail()
        await window.api.history.save({
          id: currentHistoryId,
          backgroundDataUrl: capturedImage,
          fabricJSON,
          thumbnailDataUrl
        })
      } catch (e) {
        console.error('Failed to auto-save to history', e)
      }
    }
    setCapturedImage(null)
    setCurrentHistoryId(undefined)
    setInitialFabricJSON(undefined)
    setImageNaturalSize({ w: 0, h: 0 })
    window.api.history.list().then(setHistoryList)
  }

  const openHistoryItem = async (id: string) => {
    const data = await window.api.history.get(id)
    if (!data) return
    
    const img = new Image()
    img.onload = () => {
      const nw = img.naturalWidth
      const nh = img.naturalHeight
      setImageNaturalSize({ w: nw, h: nh })
      setCanvasSize(computeCanvasSize(nw, nh, window.innerWidth, window.innerHeight))
      setInitialFabricJSON(data.fabricJSON)
      setCurrentHistoryId(id)
      setCapturedImage(data.backgroundDataUrl)
    }
    img.src = data.backgroundDataUrl
  }

  const deleteHistoryItem = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    await window.api.history.delete(id)
    window.api.history.list().then(setHistoryList)
  }

  const handleNewCapture = async () => {
    await handleHome() // Auto-save current
    window.api.triggerCapture()
  }

  const handleExtractText = async () => {
    if (!capturedImage) return
    // Use the original full-resolution captured image for best OCR accuracy.
    // The bboxes from Tesseract will be in original pixel space;
    // OcrOverlay scales them using naturalWidth/naturalHeight → displayWidth/displayHeight.
    setOcrImage(capturedImage)
    setIsOcrOpen(true)
  }

  const handleUpload = async () => {
    try {
      if (!editorRef.current) return
      setIsUploading(true)
      
      const dataUrl = await editorRef.current.exportImage('image/png')
      if (!dataUrl) throw new Error("No se pudo generar la imagen")

      const res = await fetch(dataUrl)
      const blob = await res.blob()

      const fileName = `shashachilia_${Date.now()}.png`

      // 1. Upload to storage bucket
      const { error: uploadError } = await supabase.storage
        .from('captures')
        .upload(fileName, blob, { contentType: 'image/png' })

      if (uploadError) throw uploadError

      // 2. Get public URL
      const { data: { publicUrl } } = supabase.storage
        .from('captures')
        .getPublicUrl(fileName)

      // 3. Insert into history table
      const { error: dbError } = await supabase
        .from('captures_history')
        .insert([{ storage_path: fileName, public_url: publicUrl }])

      if (dbError) {
        console.warn('Could not save to history table:', dbError)
      }

      // 4. Show modal
      setUploadedUrl(publicUrl)
      setCopiedUploadUrl(false)
      
    } catch (e: any) {
      console.error('Error uploading:', e)
      new Notification('Error al subir', { body: e.message || 'Error desconocido' })
    } finally {
      setIsUploading(false)
    }
  }

  // ─── Dashboard Screen ───────────────────────────────────────────────────────
  if (!capturedImage) {
    return (
      <div className="w-screen h-screen flex flex-col bg-[#1a1412] text-[#fcf2db] relative overflow-auto" style={{ scrollbarWidth: 'none' }}>
        {/* Ambient glows */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[350px] bg-[#f95c1a]/6 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 right-0 w-[400px] h-[300px] bg-[#f9a03f]/5 rounded-full blur-3xl pointer-events-none" />

        {/* Settings button top-right */}
        <button
          onClick={() => setIsSettingsOpen(true)}
          className="absolute top-4 right-4 z-50 flex items-center gap-2 px-3 py-2 bg-[#2c2420] border border-[#4a3b32] hover:border-[#f9a03f] hover:bg-[#3a2e28] text-[#dcd0c0] hover:text-white rounded-lg transition-all cursor-pointer shadow-lg"
        >
          <Settings size={16} />
          <span className="text-sm font-medium">Ajustes</span>
        </button>

        {/* Hero - full width with logo as dominant element */}
        <div className="flex flex-col items-center pt-8 pb-6 z-10 text-center px-8 flex-shrink-0 w-full">
          {/* Logo banner - large and prominent */}
          <div className="relative mb-6 group w-full max-w-sm mx-auto">
            {/* Glow behind logo */}
            <div className="absolute inset-4 bg-[#f95c1a]/30 rounded-3xl blur-3xl group-hover:blur-2xl transition-all duration-500 pointer-events-none" />
            <img
              src={logoImg}
              alt="Shashachilia"
              className="relative w-full max-w-xs mx-auto drop-shadow-2xl group-hover:scale-[1.02] transition-transform duration-500 object-contain"
              style={{ filter: 'drop-shadow(0 8px 32px rgba(249,92,26,0.35))' }}
            />
          </div>

          <p className="text-[#a39a92] text-sm tracking-[0.25em] uppercase mb-6 font-medium">Captura &middot; Anota &middot; Comparte</p>

          {/* CTA */}
          <button
            onClick={() => window.api.triggerCapture()}
            className="flex items-center gap-3 px-10 py-4 bg-gradient-to-r from-[#f95c1a] to-[#d84a10] hover:from-[#f96a2b] hover:to-[#e85a20] rounded-2xl text-white font-bold text-lg shadow-xl shadow-[#f95c1a]/30 transition-all duration-200 hover:scale-105 hover:shadow-[#f95c1a]/50 cursor-pointer group"
          >
            <Camera size={22} className="group-hover:scale-110 transition-transform" />
            Capturar Pantalla
          </button>

          <p className="text-[#a39a92] text-sm mt-4">
            Atajo global:{' '}
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="inline-flex items-center gap-1 cursor-pointer group/kbd"
            >
              <kbd className="px-2 py-1 bg-[#2c2420] border border-[#4a3b32] group-hover/kbd:border-[#f9a03f] rounded text-[#dcd0c0] font-mono text-xs transition-colors">
                {currentShortcut.replace('CommandOrControl', 'Ctrl')}
              </kbd>
              <span className="text-[10px] text-[#4a3b32] group-hover/kbd:text-[#f9a03f] transition-colors">✎</span>
            </button>
          </p>
        </div>

        {/* Feature pills */}
        <div className="flex justify-center gap-3 flex-wrap px-8 mb-10 z-10 flex-shrink-0">
          {[
            { icon: '🎯', label: 'Recorte preciso' },
            { icon: '✏️', label: 'Anotaciones' },
            { icon: '📎', label: 'Exportar imagen' },
            { icon: '☁️', label: 'Subir a nube' },
            { icon: '📄', label: 'Extraer texto (OCR)' },
          ].map(({ icon, label }) => (
            <div key={label} className="flex items-center gap-2 px-3 py-1.5 bg-[#2c2420]/80 border border-[#4a3b32] rounded-full text-sm text-[#dcd0c0]">
              <span>{icon}</span>
              <span>{label}</span>
            </div>
          ))}
        </div>

        {/* History Gallery */}
        {historyList.length > 0 && (
          <div className="px-8 pb-12 z-10 max-w-6xl mx-auto w-full">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Clock size={18} className="text-[#f9a03f]" />
                Historial Reciente
              </h2>
              <span className="text-xs text-[#a39a92]">{historyList.length} capturas</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {historyList.map(item => (
                <div
                  key={item.id}
                  onClick={() => openHistoryItem(item.id)}
                  className="group relative bg-[#2c2420] border border-[#4a3b32] rounded-xl overflow-hidden aspect-video cursor-pointer hover:border-[#f95c1a] hover:shadow-lg hover:shadow-[#f95c1a]/20 transition-all duration-200 hover:-translate-y-0.5"
                >
                  <img
                    src={item.thumbnailDataUrl}
                    alt="historial"
                    className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/90 to-transparent flex justify-between items-end opacity-0 group-hover:opacity-100 transition-opacity">
                    <span className="text-xs text-gray-300 font-medium">
                      {new Date(item.date).toLocaleDateString()}
                    </span>
                    <button
                      onClick={(e) => deleteHistoryItem(e, item.id)}
                      className="p-1.5 text-gray-400 hover:text-red-400 hover:bg-red-400/20 rounded-md transition"
                      title="Eliminar"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Settings Modal */}
        {isSettingsOpen && (
          <SettingsModal onClose={() => setIsSettingsOpen(false)} />
        )}
      </div>
    )
  }

  // ─── Editor Screen ────────────────────────────────────────────────────────
  return (
    <div className="w-screen h-screen bg-[#1a1412] overflow-hidden" style={{ display: 'flex', flexDirection: 'column' }}>
      <TopBar
        onUndo={() => editorRef.current?.undo()}
        onRedo={() => editorRef.current?.redo()}
        onCopy={handleCopy}
        onSave={handleSave}
        onPrint={handlePrint}
        onExtractText={handleExtractText}
        onUpload={handleUpload}
        isUploading={isUploading}
        onNewCapture={handleNewCapture}
        onHome={handleHome}
        onSettings={() => setIsSettingsOpen(true)}
      />

      <div style={{ flex: 1, display: 'flex', marginTop: TOPBAR_H, overflow: 'hidden' }}>
        <div
          ref={containerRef}
          style={{
            flex: 1,
            marginRight: SIDE_W,
            overflow: 'auto',
            display: 'flex',
            alignItems: zoom > 1 ? 'flex-start' : 'center',
            justifyContent: zoom > 1 ? 'flex-start' : 'center',
            padding: PADDING,
            boxSizing: 'border-box',
          }}
        >
          <div
            style={{
              background: 'repeating-conic-gradient(#2c2420 0% 25%, #1a1412 0% 50%) 0 0 / 20px 20px',
              borderRadius: 6,
              boxShadow: '0 25px 60px rgba(0,0,0,0.6)',
              display: 'inline-block',
              lineHeight: 0,
              position: 'relative',
              transform: `scale(${zoom})`,
              transformOrigin: zoom > 1 ? 'top left' : 'center center',
              transition: 'transform 0.1s ease',
            }}
          >
            {canvasSize.width > 0 && (
              <CanvasEditor
                ref={editorRef}
                imageDataUrl={capturedImage}
                initialFabricJSON={initialFabricJSON}
                width={canvasSize.width}
                height={canvasSize.height}
              />
            )}
            
            {isOcrOpen && (
              <OcrOverlay
                imageDataUrl={ocrImage}
                naturalWidth={imageNaturalSize.w}
                naturalHeight={imageNaturalSize.h}
                displayWidth={canvasSize.width}
                displayHeight={canvasSize.height}
                onClose={() => setIsOcrOpen(false)}
              />
            )}
          </div>
        </div>
      </div>

      <SideToolbar />

      {/* Zoom indicator */}
      {zoom !== 1 && (
        <div
          style={{ position: 'fixed', bottom: 16, left: '50%', transform: 'translateX(-50%)', zIndex: 60 }}
          className="flex items-center gap-2 bg-[#2c2420]/90 backdrop-blur-md border border-[#4a3b32] rounded-full px-4 py-1.5 text-sm text-[#dcd0c0] shadow-xl"
        >
          <span className="font-mono font-bold text-[#f9a03f]">{Math.round(zoom * 100)}%</span>
          <button
            onClick={() => setZoom(1)}
            className="text-[#a39a92] hover:text-white transition text-xs cursor-pointer"
            title="Restablecer zoom"
          >
            Restablecer
          </button>
        </div>
      )}

      {/* Uploaded URL Modal */}
      {uploadedUrl && (
        <div className="absolute inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-[#2c2420] border border-[#4a3b32] rounded-xl shadow-2xl p-6 w-full max-w-md flex flex-col relative animate-in fade-in zoom-in duration-200">
            <button 
              onClick={() => setUploadedUrl(null)}
              className="absolute top-4 right-4 text-[#a39a92] hover:text-white transition cursor-pointer"
            >
              <X size={20} />
            </button>
            <h3 className="text-xl font-bold text-white mb-2">¡Subida Exitosa!</h3>
            <p className="text-[#dcd0c0] text-sm mb-5">Tu captura está disponible públicamente en este enlace:</p>
            <div className="flex items-center gap-2 mb-2">
              <input 
                type="text" 
                readOnly 
                value={uploadedUrl} 
                className="flex-1 bg-[#1a1412] border border-[#4a3b32] rounded-lg px-3 py-2.5 text-sm text-[#fcf2db] outline-none focus:border-[#f95c1a]"
              />
              <button 
                onClick={() => {
                  navigator.clipboard.writeText(uploadedUrl)
                  setCopiedUploadUrl(true)
                  setTimeout(() => setCopiedUploadUrl(false), 2000)
                }}
                className="flex items-center justify-center gap-1.5 bg-[#f95c1a] hover:bg-[#d84a10] text-white rounded-lg px-4 py-2.5 font-medium transition cursor-pointer"
              >
                {copiedUploadUrl ? <Check size={16} /> : <Copy size={16} />}
                {copiedUploadUrl ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {isSettingsOpen && (
        <SettingsModal onClose={() => setIsSettingsOpen(false)} />
      )}
    </div>
  )
}

export default App
