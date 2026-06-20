import { useState } from 'react'
import {
  MousePointer2, Square, ArrowUpRight, Minus,
  Type, PenTool, Highlighter, Droplet,
  ChevronLeft, ChevronRight
} from 'lucide-react'
import { useEditorStore, ToolType } from '../store/useEditorStore'

const tools = [
  { id: 'select', icon: MousePointer2, label: 'Seleccionar' },
  { id: 'divider' },
  { id: 'rect', icon: Square, label: 'Rectángulo (arrastrar)' },
  { id: 'arrow', icon: ArrowUpRight, label: 'Flecha' },
  { id: 'line', icon: Minus, label: 'Línea' },
  { id: 'pen', icon: PenTool, label: 'Pluma libre' },
  { id: 'highlighter', icon: Highlighter, label: 'Resaltador' },
  { id: 'blur', icon: Droplet, label: 'Pixelado / Censurar' },
  { id: 'text', icon: Type, label: 'Texto' },
]

const quickColors = ['#ef4444', '#f97316', '#facc15', '#4ade80', '#60a5fa', '#a78bfa', '#f472b6', '#ffffff', '#000000']

export default function SideToolbar() {
  const { activeTool, setActiveTool, strokeColor, setStrokeColor, strokeWidth, setStrokeWidth } = useEditorStore()
  const [collapsed, setCollapsed] = useState(false)
  const [side] = useState<'left' | 'right'>('right') // could be dynamic later

  if (collapsed) {
    return (
      <div
        className={`fixed ${side === 'right' ? 'right-0' : 'left-0'} top-1/2 -translate-y-1/2 z-50`}
        style={{ top: '50%' }}
      >
        <button
          onClick={() => setCollapsed(false)}
          className="bg-[#2c2420] hover:bg-[#4a3b32] border border-[#4a3b32] text-white rounded-l-xl px-2 py-4 shadow-xl transition cursor-pointer"
          title="Mostrar herramientas"
        >
          <ChevronLeft size={16} />
        </button>
      </div>
    )
  }

  return (
    <div
      className={`fixed ${side === 'right' ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 z-50 flex flex-col items-center gap-2 bg-[#2c2420]/95 backdrop-blur-md border border-[#4a3b32] rounded-2xl shadow-2xl p-3 select-none overflow-y-auto`}
      style={{ marginTop: 24, maxHeight: 'calc(100vh - 80px)', scrollbarWidth: 'none' }}
    >
      {/* Collapse button */}
      <button
        onClick={() => setCollapsed(true)}
        className="text-gray-500 hover:text-gray-300 transition cursor-pointer mb-1"
        title="Colapsar barra"
      >
        <ChevronRight size={14} />
      </button>

      {/* Tools */}
      {tools.map((t, i) => {
        if (t.id === 'divider') return <div key={i} className="w-6 h-px bg-[#4a3b32]" />
        const Icon = t.icon!
        const isActive = activeTool === t.id
        return (
          <button
            key={t.id}
            onClick={() => setActiveTool(t.id as ToolType)}
            title={t.label}
            className={`w-9 h-9 flex items-center justify-center rounded-xl transition-all duration-150 cursor-pointer ${
              isActive
                ? 'bg-[#f95c1a] text-[#fcf2db] shadow-md shadow-[#f95c1a]/30 scale-110'
                : 'text-[#dcd0c0] hover:bg-[#4a3b32] hover:text-white'
            }`}
          >
            <Icon size={18} />
          </button>
        )
      })}

      <div className="w-6 h-px bg-[#4a3b32]" />

      {/* Color palette */}
      {quickColors.map((c) => (
        <button
          key={c}
          onClick={() => setStrokeColor(c)}
          title={c}
          className="w-6 h-6 rounded-full border-2 transition-transform hover:scale-125 cursor-pointer"
          style={{
            background: c,
            borderColor: strokeColor === c ? '#fcf2db' : 'transparent',
            boxShadow: strokeColor === c ? `0 0 0 2px #f95c1a` : 'none',
          }}
        />
      ))}

      {/* Custom color */}
      <div className="relative" title="Color personalizado">
        <input
          type="color"
          value={strokeColor}
          onChange={(e) => setStrokeColor(e.target.value)}
          className="opacity-0 absolute inset-0 w-full h-full cursor-pointer"
        />
        <div
          className="w-6 h-6 rounded-full border-2 border-white/30 flex items-center justify-center text-[9px] font-bold text-white cursor-pointer"
          style={{ background: strokeColor }}
          title="Selector avanzado"
        >
          ✎
        </div>
      </div>

      <div className="w-6 h-px bg-[#4a3b32]" />

      {/* Stroke width */}
      <div className="flex flex-col items-center gap-1" title="Grosor de línea">
        <div
          className="rounded-full bg-white"
          style={{ width: Math.max(3, strokeWidth * 1.2), height: Math.max(3, strokeWidth * 1.2) }}
        />
        <input
          type="range"
          min="1"
          max="20"
          value={strokeWidth}
          onChange={(e) => setStrokeWidth(Number(e.target.value))}
          className="h-20 accent-[#f95c1a] cursor-pointer"
          style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
          title="Grosor"
        />
        <span className="text-gray-500 text-[10px]">{strokeWidth}px</span>
      </div>
    </div>
  )
}
