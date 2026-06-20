import { app, shell, BrowserWindow, ipcMain, globalShortcut, desktopCapturer, screen, clipboard, nativeImage, dialog, Tray, Menu } from 'electron'
import { join } from 'path'
import { promises as fs } from 'fs'
import fsSync from 'fs'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import { setupHistoryIPC } from './history'

let isQuitting = false
let tray: Tray | null = null
let currentShortcut = 'CommandOrControl+Shift+S'

function getSettingsPath() {
  return join(app.getPath('userData'), 'settings.json')
}

function loadSettings() {
  try {
    const path = getSettingsPath()
    if (fsSync.existsSync(path)) {
      const data = fsSync.readFileSync(path, 'utf8')
      const json = JSON.parse(data)
      if (json.shortcut) currentShortcut = json.shortcut
    }
  } catch (e) {
    console.error('Failed to load settings', e)
  }
}

function saveSettings() {
  try {
    const path = getSettingsPath()
    fsSync.writeFileSync(path, JSON.stringify({ shortcut: currentShortcut }), 'utf8')
  } catch (e) {
    console.error('Failed to save settings', e)
  }
}

// ─── Lazy-load Tesseract so startup stays fast ─────────────────────────────
let _tesseractWorker: import('tesseract.js').Worker | null = null
async function getTesseractWorker() {
  if (_tesseractWorker) return _tesseractWorker
  const { createWorker } = await import('tesseract.js')
  _tesseractWorker = await createWorker('spa+eng', 1)
  return _tesseractWorker
}

let mainWindow: BrowserWindow | null = null
let overlayWindow: BrowserWindow | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1024,
    height: 768,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  mainWindow.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault()
      mainWindow?.hide()
    }
  })
}

function createOverlayWindow(imageSrc: string): void {
  if (overlayWindow) {
    overlayWindow.close()
  }

  const primaryDisplay = screen.getPrimaryDisplay()
  const { width, height, x, y } = primaryDisplay.bounds

  overlayWindow = new BrowserWindow({
    width,
    height,
    x,
    y,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    fullscreen: process.platform === 'win32',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    overlayWindow.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#/overlay`)
  } else {
    overlayWindow.loadFile(join(__dirname, '../renderer/index.html'), { hash: '/overlay' })
  }

  overlayWindow.webContents.on('did-finish-load', () => {
    overlayWindow?.webContents.send('capture-source', imageSrc)
  })
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.electron')

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  setupHistoryIPC()

  ipcMain.on('close-overlay', () => {
    if (overlayWindow) {
      overlayWindow.close()
      overlayWindow = null
    }
  })

  ipcMain.on('capture-cropped', (_, dataUrl) => {
    if (overlayWindow) {
      overlayWindow.close()
      overlayWindow = null
    }
    if (mainWindow) {
      mainWindow.show()
      mainWindow.webContents.send('load-image', dataUrl)
    }
  })

  ipcMain.on('copy-image', (_, dataUrl: string) => {
    try {
      const img = nativeImage.createFromDataURL(dataUrl)
      clipboard.writeImage(img)
    } catch (error) {
      console.error('Failed to copy image', error)
    }
  })

  ipcMain.handle('save-image', async (event, dataUrl: string, defaultName: string) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return false
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: 'Guardar Captura',
      defaultPath: defaultName,
      filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg'] }]
    })
    if (canceled || !filePath) return false
    try {
      const base64Data = dataUrl.replace(/^data:image\/\w+;base64,/, '')
      const buffer = Buffer.from(base64Data, 'base64')
      await fs.writeFile(filePath, buffer)
      return true
    } catch (e) {
      console.error('Failed to save image', e)
      return false
    }
  })

  ipcMain.on('print-image', (_, dataUrl: string) => {
    const printWin = new BrowserWindow({ show: false })
    const html = `<html><body style="margin:0;display:flex;justify-content:center;align-items:center;height:100vh;"><img src="${dataUrl}" style="max-width:100%;max-height:100%;object-fit:contain;" onload="window.print(); setTimeout(()=>window.close(), 100);"/></body></html>`
    printWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
  })

  ipcMain.handle('ocr:recognize', async (_, dataUrl: string) => {
    try {
      const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '')
      const buffer = Buffer.from(base64, 'base64')
      const worker = await getTesseractWorker()
      await worker.setParameters({ tessedit_pageseg_mode: '11' as any })
      const { data } = await worker.recognize(buffer, {}, { tsv: true, text: true })

      // Tesseract TSV columns: level page_num block_num par_num line_num word_num left top width height conf text
      // level 4 = line, level 5 = word
      const tsv: string = (data as any).tsv ?? ''
      const rows = tsv.split('\n').slice(1)

      type OcrLine = { text: string; bbox: { x0: number, y0: number, x1: number, y1: number } }
      const lines: OcrLine[] = []
      let currentLine: (OcrLine & { block: string, par: string, lineNum: string, height: number }) | null = null

      for (const row of rows) {
        const cols = row.split('\t')
        if (cols.length < 12) continue
        const [level, , block, par, lineNum, , left, top, width, height, conf, ...textParts] = cols
        if (level !== '5') continue        // word level only
        
        const confNum = parseFloat(conf)
        if (confNum < 50) continue // baseline filter

        const word = textParts.join('\t').trim()
        if (!word) continue

        // Filter out pure symbols (e.g., lines, boxes hallucinated as _, |, -)
        if (/^[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ]+$/.test(word)) continue

        // Stricter filter for very short words (often hallucinated on faces/textures)
        if (word.length <= 2 && confNum < 75) {
          const lower = word.toLowerCase()
          const validShorts = ['y','o','a','e','u','de','la','el','en','un','su','me','se','te','al','lo','ni','si','no','es','mi','tu','in','on','at','to','is','it','of','or','as','be','do','go','an','am','if']
          if (!validShorts.includes(lower)) continue
        }

        const l = parseInt(left)
        const t = parseInt(top)
        const w = parseInt(width)
        const h = parseInt(height)

        if (!currentLine || currentLine.block !== block || currentLine.par !== par || currentLine.lineNum !== lineNum || (l - currentLine.bbox.x1 > currentLine.height * 2)) {
          if (currentLine) lines.push({ text: currentLine.text, bbox: currentLine.bbox })
          currentLine = { 
            block, par, lineNum, 
            text: word, 
            bbox: { x0: l, y0: t, x1: l + w, y1: t + h },
            height: h
          }
        } else {
          currentLine.text += ' ' + word
          currentLine.bbox.x1 = Math.max(currentLine.bbox.x1, l + w)
          currentLine.bbox.y1 = Math.max(currentLine.bbox.y1, t + h)
          currentLine.height = Math.max(currentLine.height, h)
        }
      }
      if (currentLine) lines.push({ text: currentLine.text, bbox: currentLine.bbox })

      return lines.map(l => ({
        text: l.text.trim(),
        bbox: { x0: l.bbox.x0, y0: l.bbox.y0, x1: l.bbox.x1, y1: l.bbox.y1 }
      }))
    } catch (e: any) {
      console.error('OCR main error:', e)
      throw new Error(e.message || 'OCR failed')
    }
  })


  const handleCapture = async () => {
    try {
      const primaryDisplay = screen.getPrimaryDisplay()
      const { width, height } = primaryDisplay.bounds
      const scaleFactor = primaryDisplay.scaleFactor

      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width: width * scaleFactor, height: height * scaleFactor }
      })

      const primarySource = sources[0]
      if (primarySource) {
        const imageSrc = primarySource.thumbnail.toDataURL()
        createOverlayWindow(imageSrc)
      }
    } catch (error) {
      console.error('Error capturing screen:', error)
    }
  }

  ipcMain.on('trigger-capture', () => {
    if (mainWindow) {
      mainWindow.hide()
      setTimeout(() => {
        handleCapture()
      }, 300)
    } else {
      handleCapture()
    }
  })

  // Settings IPC
  ipcMain.handle('settings:get', () => {
    return { shortcut: currentShortcut }
  })

  ipcMain.handle('settings:set-shortcut', (_, shortcut: string) => {
    globalShortcut.unregister(currentShortcut)
    currentShortcut = shortcut
    const success = globalShortcut.register(currentShortcut, handleCapture)
    if (success) {
      saveSettings()
    } else {
      console.error('Failed to register new shortcut:', shortcut)
    }
    return success
  })

  loadSettings()
  globalShortcut.register(currentShortcut, handleCapture)

  // System Tray Setup
  const trayIconPath = join(__dirname, '../../resources/icon.png')
  tray = new Tray(trayIconPath)
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Abrir Shashachilia', click: () => mainWindow?.show() },
    { label: 'Capturar Pantalla', click: () => handleCapture() },
    { type: 'separator' },
    { label: 'Salir', click: () => { isQuitting = true; app.quit() } }
  ])
  tray.setToolTip('Shashachilia')
  tray.setContextMenu(contextMenu)
  tray.on('double-click', () => mainWindow?.show())

  createWindow()

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    } else {
      mainWindow?.show()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    // Override default behavior to keep app alive in tray
    // app.quit()
  }
})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
})

