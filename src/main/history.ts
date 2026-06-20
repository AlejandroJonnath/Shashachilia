import { app, ipcMain } from 'electron'
import { join } from 'path'
import { promises as fs, existsSync, mkdirSync } from 'fs'

const historyDir = join(app.getPath('userData'), 'history')

// Ensure directory exists
if (!existsSync(historyDir)) {
  mkdirSync(historyDir, { recursive: true })
}

const listFilePath = join(historyDir, 'list.json')

export interface HistoryItemMeta {
  id: string
  date: number
  thumbnailDataUrl: string
}

export interface HistoryItemData {
  backgroundDataUrl: string
  fabricJSON: string
}

async function getList(): Promise<HistoryItemMeta[]> {
  try {
    if (!existsSync(listFilePath)) return []
    const content = await fs.readFile(listFilePath, 'utf-8')
    return JSON.parse(content)
  } catch (error) {
    console.error('Error reading history list:', error)
    return []
  }
}

async function saveList(list: HistoryItemMeta[]): Promise<void> {
  await fs.writeFile(listFilePath, JSON.stringify(list), 'utf-8')
}

export function setupHistoryIPC() {
  ipcMain.handle('history:save', async (_, item: { id?: string, thumbnailDataUrl: string, backgroundDataUrl: string, fabricJSON: string }) => {
    try {
      const id = item.id || Date.now().toString()
      const date = Date.now()
      
      const list = await getList()
      // Remove existing if updating
      const filtered = list.filter(x => x.id !== id)
      filtered.unshift({ id, date, thumbnailDataUrl: item.thumbnailDataUrl })
      
      // Save data file
      const data: HistoryItemData = {
        backgroundDataUrl: item.backgroundDataUrl,
        fabricJSON: item.fabricJSON
      }
      await fs.writeFile(join(historyDir, `${id}.json`), JSON.stringify(data), 'utf-8')
      
      // Update list
      await saveList(filtered)
      return id
    } catch (e) {
      console.error('Failed to save history item', e)
      throw e
    }
  })

  ipcMain.handle('history:list', async () => {
    return await getList()
  })

  ipcMain.handle('history:get', async (_, id: string) => {
    try {
      const p = join(historyDir, `${id}.json`)
      if (!existsSync(p)) return null
      const content = await fs.readFile(p, 'utf-8')
      return JSON.parse(content) as HistoryItemData
    } catch (e) {
      console.error('Failed to get history item', e)
      return null
    }
  })

  ipcMain.handle('history:delete', async (_, id: string) => {
    try {
      const list = await getList()
      const filtered = list.filter(x => x.id !== id)
      await saveList(filtered)
      
      const p = join(historyDir, `${id}.json`)
      if (existsSync(p)) {
        await fs.unlink(p)
      }
      return true
    } catch (e) {
      console.error('Failed to delete history item', e)
      return false
    }
  })
}
