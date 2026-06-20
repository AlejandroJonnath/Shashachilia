import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {
  closeOverlay: () => ipcRenderer.send('close-overlay'),
  captureCropped: (dataUrl: string) => ipcRenderer.send('capture-cropped', dataUrl),
  triggerCapture: () => ipcRenderer.send('trigger-capture'),
  onCaptureSource: (callback: (dataUrl: string) => void) => {
    ipcRenderer.on('capture-source', (_event, dataUrl) => callback(dataUrl))
  },
  onLoadImage: (callback: (dataUrl: string) => void) => {
    ipcRenderer.on('load-image', (_event, dataUrl) => callback(dataUrl))
  },
  saveImage: (dataUrl: string, defaultName: string) => ipcRenderer.invoke('save-image', dataUrl, defaultName),
  copyImage: (dataUrl: string) => ipcRenderer.send('copy-image', dataUrl),
  printImage: (dataUrl: string) => ipcRenderer.send('print-image', dataUrl),
  recognizeText: (dataUrl: string) => ipcRenderer.invoke('ocr:recognize', dataUrl),
  history: {
    save: (item: any) => ipcRenderer.invoke('history:save', item),
    list: () => ipcRenderer.invoke('history:list'),
    get: (id: string) => ipcRenderer.invoke('history:get', id),
    delete: (id: string) => ipcRenderer.invoke('history:delete', id)
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    setShortcut: (shortcut: string) => ipcRenderer.invoke('settings:set-shortcut', shortcut)
  }
}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
