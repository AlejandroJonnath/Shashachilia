import { useState, useEffect, useCallback } from 'react'
import { X, Keyboard, Check, Loader2 } from 'lucide-react'

interface SettingsModalProps {
  onClose: () => void
}

// Mapea e.key a nombres que Electron entiende
function normalizeKey(e: KeyboardEvent): string {
  const key = e.key

  // Función map para teclas especiales
  const specialKeys: Record<string, string> = {
    'F1': 'F1', 'F2': 'F2', 'F3': 'F3', 'F4': 'F4',
    'F5': 'F5', 'F6': 'F6', 'F7': 'F7', 'F8': 'F8',
    'F9': 'F9', 'F10': 'F10', 'F11': 'F11', 'F12': 'F12',
    'Insert': 'Insert', 'Delete': 'Delete', 'Home': 'Home', 'End': 'End',
    'PageUp': 'PageUp', 'PageDown': 'PageDown',
    'ArrowUp': 'Up', 'ArrowDown': 'Down', 'ArrowLeft': 'Left', 'ArrowRight': 'Right',
    'Backspace': 'Backspace', 'Tab': 'Tab', 'Escape': 'Escape',
    'Space': 'Space', ' ': 'Space',
    'Enter': 'Return', 'NumpadEnter': 'Return',
    'Control': 'CommandOrControl', 'Shift': 'Shift', 'Alt': 'Alt',
    'CapsLock': 'CapsLock', 'PrintScreen': 'PrintScreen',
    'Pause': 'Pause', 'ScrollLock': 'ScrollLock',
    '-': 'numsub', '_': 'numsub',
    '+': 'numadd', '=': 'numadd',
    '*': 'nummult',
    '/': 'numdiv',
    '.': 'numdec',
    ',': 'comma',
  }

  if (specialKeys[key]) return specialKeys[key]

  // Tecla de un solo carácter alfanumérico
  if (key.length === 1) return key.toUpperCase()

  return key
}

function isModifier(key: string) {
  return ['CommandOrControl', 'Shift', 'Alt'].includes(key)
}

export default function SettingsModal({ onClose }: SettingsModalProps) {
  const [currentShortcut, setCurrentShortcut] = useState<string>('Cargando...')
  const [isRecording, setIsRecording] = useState(false)
  const [liveDisplay, setLiveDisplay] = useState<string>('')
  const [isSaving, setIsSaving] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    window.api.settings.get().then((res) => {
      setCurrentShortcut(res.shortcut)
    })
  }, [])

  const saveShortcut = useCallback(async (newShortcut: string) => {
    setIsSaving(true)
    setErrorMsg(null)
    const success = await window.api.settings.setShortcut(newShortcut)
    setIsSaving(false)
    if (success) {
      setCurrentShortcut(newShortcut)
      setSaveSuccess(true)
      setTimeout(() => setSaveSuccess(false), 2000)
    } else {
      setErrorMsg('Esa tecla ya está reservada por el sistema. Prueba otra.')
    }
  }, [])

  useEffect(() => {
    if (!isRecording) return

    const held = new Set<string>()

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()

      const normalized = normalizeKey(e)
      held.add(normalized)

      const parts = [
        ...Array.from(held).filter(isModifier),
        ...Array.from(held).filter(k => !isModifier(k)),
      ]
      setLiveDisplay(parts.join('+'))
    }

    const handleKeyUp = async (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()

      const normalized = normalizeKey(e)

      // Si la tecla levantada NO es un modificador, registrar el atajo
      if (!isModifier(normalized)) {
        const parts = [
          ...Array.from(held).filter(isModifier),
          ...Array.from(held).filter(k => !isModifier(k)),
        ]
        const newShortcut = parts.join('+')
        setIsRecording(false)

        if (newShortcut) {
          await saveShortcut(newShortcut)
        }
      }

      held.delete(normalized)
    }

    window.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('keyup', handleKeyUp, true)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('keyup', handleKeyUp, true)
    }
  }, [isRecording, saveShortcut])

  const startRecording = () => {
    setLiveDisplay('')
    setErrorMsg(null)
    setSaveSuccess(false)
    setIsRecording(true)
  }

  const cancelRecording = () => {
    setIsRecording(false)
    setLiveDisplay('')
  }

  const displayShortcut = (s: string) =>
    s.replace('CommandOrControl', 'Ctrl').replace('+', ' + ')

  return (
    <div className="absolute inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-[#2c2420] border border-[#4a3b32] rounded-xl shadow-2xl p-6 w-full max-w-md flex flex-col relative">
        <button 
          onClick={onClose}
          className="absolute top-4 right-4 text-[#a39a92] hover:text-white transition cursor-pointer"
        >
          <X size={20} />
        </button>
        
        <h3 className="text-xl font-bold text-white mb-2 flex items-center gap-2">
          <Keyboard size={20} className="text-[#f95c1a]" />
          Ajustes
        </h3>
        <p className="text-[#dcd0c0] text-sm mb-6">
          Elige cualquier tecla (o combinación) para capturar la pantalla en cualquier momento, incluso con el programa minimizado.
        </p>
        
        <div className="mb-4">
          <label className="block text-sm font-medium text-[#a39a92] mb-2">Tecla de Captura Global</label>
          
          {!isRecording ? (
            <button
              onClick={startRecording}
              className="w-full flex items-center justify-between bg-[#1a1412] border-2 border-[#4a3b32] hover:border-[#f9a03f] rounded-lg px-4 py-3 transition cursor-pointer group"
            >
              <span className="font-mono text-white text-sm tracking-wide">
                {displayShortcut(currentShortcut)}
              </span>
              <span className="text-xs text-[#a39a92] group-hover:text-[#f9a03f] transition">Cambiar</span>
            </button>
          ) : (
            <div className="bg-[#1a1412] border-2 border-[#f95c1a] rounded-lg px-4 py-3 shadow-[0_0_20px_rgba(249,92,26,0.15)]">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[#f95c1a] text-sm animate-pulse">
                  {liveDisplay || 'Presiona una tecla...'}
                </span>
                <button
                  onClick={cancelRecording}
                  className="text-xs text-[#a39a92] hover:text-white transition cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {isRecording && (
            <p className="text-xs text-[#a39a92] mt-2">
              Puedes usar <span className="text-white">una sola tecla</span> (F5, Inicio...) o una <span className="text-white">combinación</span> (Ctrl+Shift+S). Suelta para confirmar.
            </p>
          )}

          {isSaving && (
            <div className="flex items-center gap-2 mt-3 text-sm text-[#f9a03f]">
              <Loader2 size={14} className="animate-spin" /> Guardando...
            </div>
          )}

          {saveSuccess && !isSaving && (
            <div className="flex items-center gap-2 mt-3 text-sm text-[#a8cf45]">
              <Check size={14} /> Guardado correctamente
            </div>
          )}

          {errorMsg && !isSaving && (
            <p className="text-xs text-red-400 mt-2">{errorMsg}</p>
          )}
        </div>

        <div className="mt-2 pt-4 border-t border-[#4a3b32]">
          <p className="text-xs text-[#a39a92]">
            💡 Ejemplos: <span className="font-mono text-[#dcd0c0]">F5</span>, <span className="font-mono text-[#dcd0c0]">Insert</span>, <span className="font-mono text-[#dcd0c0]">Ctrl+Shift+S</span>, <span className="font-mono text-[#dcd0c0]">Alt+Z</span>
          </p>
        </div>
      </div>
    </div>
  )
}
