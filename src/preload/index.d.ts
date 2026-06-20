import { ElectronAPI } from '@electron-toolkit/preload'

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      closeOverlay: () => void
      captureCropped: (dataUrl: string) => void
      triggerCapture: () => void
      onCaptureSource: (callback: (dataUrl: string) => void) => void
      onLoadImage: (callback: (dataUrl: string) => void) => void
      saveImage: (dataUrl: string, defaultName: string) => Promise<boolean>
      copyImage: (dataUrl: string) => void
      printImage: (dataUrl: string) => void
      recognizeText: (dataUrl: string) => Promise<Array<{ text: string, bbox: { x0: number, y0: number, x1: number, y1: number } }>>
      history: {
        save: (item: { id?: string, thumbnailDataUrl: string, backgroundDataUrl: string, fabricJSON: string }) => Promise<string>
        list: () => Promise<{ id: string, date: number, thumbnailDataUrl: string }[]>
        get: (id: string) => Promise<{ backgroundDataUrl: string, fabricJSON: string } | null>
        delete: (id: string) => Promise<boolean>
      }
      settings: {
        get: () => Promise<{ shortcut: string }>
        setShortcut: (shortcut: string) => Promise<boolean>
      }
    }
  }
}
