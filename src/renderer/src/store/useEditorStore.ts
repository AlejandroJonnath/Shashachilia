import { create } from 'zustand'

export type ToolType = 'select' | 'pen' | 'rect' | 'arrow' | 'line' | 'text' | 'highlighter' | 'blur'

interface EditorState {
  activeTool: ToolType
  strokeColor: string
  strokeWidth: number
  isDrawing: boolean
  
  setActiveTool: (tool: ToolType) => void
  setStrokeColor: (color: string) => void
  setStrokeWidth: (width: number) => void
  setIsDrawing: (isDrawing: boolean) => void
}

export const useEditorStore = create<EditorState>((set) => ({
  activeTool: 'select',
  strokeColor: '#ef4444', // Default Red
  strokeWidth: 4,
  isDrawing: false,

  setActiveTool: (tool) => set({ activeTool: tool }),
  setStrokeColor: (color) => set({ strokeColor: color }),
  setStrokeWidth: (width) => set({ strokeWidth: width }),
  setIsDrawing: (isDrawing) => set({ isDrawing })
}))
