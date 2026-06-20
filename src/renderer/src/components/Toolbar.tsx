import {
  MousePointer2, Square, ArrowUpRight, Minus,
  Type, PenTool, Highlighter, Droplet,
  Undo, Redo, Download, Copy, Printer,
  Camera
} from 'lucide-react'
import { useEditorStore, ToolType } from '../store/useEditorStore'

const tools = [
  { id: 'select', icon: MousePointer2, label: 'Seleccionar' },
  { id: 'rect', icon: Square, label: 'Rectángulo' },
  { id: 'arrow', icon: ArrowUpRight, label: 'Flecha' },
  { id: 'line', icon: Minus, label: 'Línea' },
  { id: 'pen', icon: PenTool, label: 'Pluma' },
  { id: 'highlighter', icon: Highlighter, label: 'Resaltador' },
  { id: 'blur', icon: Droplet, label: 'Pixelado' },
  { id: 'text', icon: Type, label: 'Texto' },
]

const quickColors = ['#ef4444','#f97316','#facc15','#4ade80','#60a5fa','#a78bfa','#f472b6','#ffffff','#000000']

interface ToolbarProps {
  onUndo: () => void
  onRedo: () => void
  onCopy: () => void
  onSave: (format: 'png' | 'jpg') => void
  onPrint: () => void
  onNewCapture: () => void
}

export default function Toolbar({ onUndo, onRedo, onCopy, onSave, onPrint, onNewCapture }: ToolbarProps) {
  const { activeTool, setActiveTool, strokeColor, setStrokeColor, strokeWidth, setStrokeWidth } = useEditorStore()

  return (
    <div className="absolute top-4 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-gray-900/95 backdrop-blur-md px-3 py-2 rounded-2xl shadow-2xl border border-gray-700/60 select-none z-50 flex-wrap max-w-[98vw]">

      {/* Tool Selector */}
      <div className="flex items-center gap-1">
        {tools.map((t) => {
          const Icon = t.icon
          const isActive = activeTool === t.id
          return (
            <button
              key={t.id}
              onClick={() => setActiveTool(t.id as ToolType)}
              title={t.label}
              className={`p-2 rounded-xl transition-all duration-150 cursor-pointer ${
                isActive
                  ? 'bg-blue-500 text-white shadow-md shadow-blue-500/30 scale-105'
                  : 'text-gray-400 hover:bg-gray-700 hover:text-white'
              }`}
            >
              <Icon size={18} />
            </button>
          )
        })}
      </div>

      <div className="w-px h-7 bg-gray-700" />

      {/* Quick color palette */}
      <div className="flex items-center gap-1">
        {quickColors.map((c) => (
          <button
            key={c}
            onClick={() => setStrokeColor(c)}
            title={c}
            className="w-5 h-5 rounded-full border-2 transition-transform hover:scale-125 cursor-pointer"
            style={{
              background: c,
              borderColor: strokeColor === c ? '#fff' : 'transparent',
            }}
          />
        ))}
        {/* Custom color picker */}
        <div className="relative ml-1" title="Color personalizado">
          <input
            type="color"
            value={strokeColor}
            onChange={(e) => setStrokeColor(e.target.value)}
            className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
          />
          <div
            className="w-6 h-6 rounded-full border-2 border-white/40 flex items-center justify-center cursor-pointer text-[9px] font-bold text-white"
            style={{ background: strokeColor }}
          >
            +
          </div>
        </div>
      </div>

      <div className="w-px h-7 bg-gray-700" />

      {/* Stroke width */}
      <div className="flex items-center gap-2 px-1">
        <div
          className="rounded-full bg-white"
          style={{ width: Math.max(4, strokeWidth * 1.5), height: Math.max(4, strokeWidth * 1.5) }}
        />
        <input
          type="range"
          min="1"
          max="20"
          value={strokeWidth}
          onChange={(e) => setStrokeWidth(Number(e.target.value))}
          className="w-20 accent-blue-500 cursor-pointer"
          title="Grosor de línea"
        />
      </div>

      <div className="w-px h-7 bg-gray-700" />

      {/* History */}
      <div className="flex items-center gap-1">
        <button
          onClick={onUndo}
          className="p-2 text-gray-400 hover:bg-gray-700 hover:text-white rounded-xl transition cursor-pointer"
          title="Deshacer (Ctrl+Z)"
        >
          <Undo size={18} />
        </button>
        <button
          onClick={onRedo}
          className="p-2 text-gray-400 hover:bg-gray-700 hover:text-white rounded-xl transition cursor-pointer"
          title="Rehacer (Ctrl+Y)"
        >
          <Redo size={18} />
        </button>
      </div>

      <div className="w-px h-7 bg-gray-700" />

      {/* Actions */}
      <div className="flex items-center gap-1">
        <button onClick={onCopy} className="p-2 text-blue-400 hover:bg-blue-500/20 hover:text-blue-300 rounded-xl transition cursor-pointer" title="Copiar imagen al portapapeles">
          <Copy size={18} />
        </button>
        <button onClick={() => onSave('png')} className="p-2 text-green-400 hover:bg-green-500/20 hover:text-green-300 rounded-xl transition cursor-pointer" title="Guardar como PNG">
          <Download size={18} />
        </button>
        <button onClick={onPrint} className="p-2 text-purple-400 hover:bg-purple-500/20 hover:text-purple-300 rounded-xl transition cursor-pointer" title="Imprimir">
          <Printer size={18} />
        </button>
        <button onClick={onNewCapture} className="p-2 text-yellow-400 hover:bg-yellow-500/20 hover:text-yellow-300 rounded-xl transition cursor-pointer" title="Nueva Captura">
          <Camera size={18} />
        </button>
      </div>
    </div>
  )
}
