import {
  Undo, Redo, Download, Copy, Printer, Camera, Home, FileText, Loader2, Settings
} from 'lucide-react'
// @ts-expect-error vite asset import
import logoImg from '../../../../resources/logo.png?asset'

interface TopBarProps {
  onUndo: () => void
  onRedo: () => void
  onCopy: () => void
  onSave: () => void
  onPrint: () => void
  onExtractText: () => void
  onUpload: () => void
  isUploading: boolean
  onNewCapture: () => void
  onHome: () => void
  onSettings: () => void
}

export default function TopBar({ onUndo, onRedo, onCopy, onSave, onPrint, onExtractText, onUpload, isUploading, onNewCapture, onHome, onSettings }: TopBarProps) {

  return (
    <div 
      className="fixed top-0 left-0 right-0 h-14 bg-[#2c2420]/95 backdrop-blur-md border-b border-[#4a3b32] flex items-center px-3 gap-2 md:gap-3 z-50 select-none overflow-x-auto shadow-sm" 
      style={{ scrollbarWidth: 'none' }}
    >
      
      {/* Primary Actions - Left aligned */}
      <button
        onClick={onSettings}
        title="Ajustes (Atajo global)"
        className="flex-shrink-0 flex items-center justify-center p-2 text-[#fcf2db] hover:bg-[#4a3b32] rounded-lg transition"
      >
        <Settings size={18} />
      </button>

      <button
        onClick={onHome}
        title="Volver al inicio"
        className="flex-shrink-0 flex items-center gap-1.5 px-3 py-2 text-[#fcf2db] hover:bg-[#4a3b32] rounded-lg transition"
      >
        <Home size={18} /> <span className="hidden sm:inline text-sm font-medium">Inicio</span>
      </button>

      <button
        onClick={onNewCapture}
        className="flex-shrink-0 flex items-center gap-1.5 px-3 md:px-4 py-2 bg-[#f95c1a] hover:bg-[#d84a10] text-white rounded-lg font-bold text-sm transition shadow-md shadow-[#f95c1a]/20 cursor-pointer whitespace-nowrap"
      >
        <Camera size={16} strokeWidth={2.5} /> <span className="hidden xs:inline">Nueva Captura</span>
      </button>

      <div className="w-px h-6 bg-[#4a3b32] flex-shrink-0 mx-1 md:mx-2" />

      {/* History */}
      <button onClick={onUndo} title="Deshacer (Ctrl+Z)" className="flex-shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 text-[#dcd0c0] hover:bg-[#4a3b32] hover:text-white rounded-lg transition text-sm cursor-pointer whitespace-nowrap">
        <Undo size={16} /> <span className="hidden lg:inline">Deshacer</span>
      </button>
      <button onClick={onRedo} title="Rehacer (Ctrl+Y)" className="flex-shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 text-[#dcd0c0] hover:bg-[#4a3b32] hover:text-white rounded-lg transition text-sm cursor-pointer whitespace-nowrap">
        <Redo size={16} /> <span className="hidden lg:inline">Rehacer</span>
      </button>

      <div className="w-px h-6 bg-[#4a3b32] flex-shrink-0 mx-1 md:mx-2" />

      {/* Actions */}
      <button onClick={onCopy} title="Copiar imagen" className="flex-shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 text-[#f9a03f] hover:bg-[#f9a03f]/15 rounded-lg transition text-sm cursor-pointer whitespace-nowrap">
        <Copy size={16} /> <span className="hidden md:inline">Copiar</span>
      </button>

      <button
        onClick={onSave}
        title="Guardar imagen"
        className="flex-shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 text-[#a8cf45] hover:bg-[#a8cf45]/15 rounded-lg transition text-sm cursor-pointer whitespace-nowrap"
      >
        <Download size={16} /> <span className="hidden md:inline">Guardar</span>
      </button>

      <button onClick={onPrint} title="Imprimir" className="flex-shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 text-[#e07a5f] hover:bg-[#e07a5f]/15 rounded-lg transition text-sm cursor-pointer whitespace-nowrap">
        <Printer size={16} /> <span className="hidden md:inline">Imprimir</span>
      </button>

      <div className="w-px h-6 bg-[#4a3b32] flex-shrink-0 mx-1 md:mx-2" />

      <button 
        onClick={onExtractText} 
        title="Extraer texto de la imagen (OCR)"
        className="flex-shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 text-[#f95c1a] hover:bg-[#f95c1a]/15 rounded-lg transition text-sm cursor-pointer whitespace-nowrap font-medium"
      >
        <FileText size={16} /> <span className="hidden sm:inline">Extraer Texto</span>
      </button>

      {/* Upload button */}
      <button 
        onClick={onUpload} 
        disabled={isUploading}
        title="Subir a Nube (Supabase)"
        className={`flex-shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg transition text-sm whitespace-nowrap font-medium ${isUploading ? 'text-[#a39a92] bg-[#3a302a] cursor-not-allowed' : 'text-[#5ea8ff] hover:bg-[#5ea8ff]/15 cursor-pointer'}`}
      >
        {isUploading ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"></path><path d="M12 12v9"></path><path d="m16 16-4-4-4 4"></path></svg>
        )}
        <span className="hidden sm:inline">{isUploading ? 'Subiendo...' : 'Subir a Nube'}</span>
      </button>

      <div className="flex-1 min-w-[10px]" />

      {/* Logo - Right aligned */}
      <div className="flex items-center gap-2 pr-2 flex-shrink-0 opacity-90 pointer-events-none">
        <span className="hidden xl:inline font-bold text-[#fcf2db] text-sm tracking-wide">Shashachilia</span>
        <div className="w-8 h-8 rounded-full border-2 border-[#4a3b32] overflow-hidden flex items-center justify-center bg-[#fcf2db]">
          <img src={logoImg} alt="Logo" className="w-full h-full object-cover" />
        </div>
      </div>

    </div>
  )
}
