import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { join } from 'path'
import { cpus } from 'os'
import { BatchProcessor } from './services/batchProcessor'
import { collectFromPaths, scanImages } from './services/scanner'
import {
  ConversionSettings,
  DEFAULT_SETTINGS,
  ProgressSnapshot
} from '../shared/formats'

let mainWindow: BrowserWindow | null = null
const batch = new BatchProcessor()

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 960,
    height: 780,
    minWidth: 720,
    minHeight: 600,
    title: 'Image Convertor',
    backgroundColor: '#1a1f24',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  batch.setListener((snap) => {
    mainWindow?.webContents.send('conversion:progress', snap)
  })
  batch.getLogger().setListener(() => {
    // progress snapshot already includes logs
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function sendProgress(snap: ProgressSnapshot): void {
  mainWindow?.webContents.send('conversion:progress', snap)
}

app.whenReady().then(() => {
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

ipcMain.handle('dialog:selectFolder', async () => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    properties: ['openDirectory']
  })
  if (result.canceled || result.filePaths.length === 0) return null
  return result.filePaths[0]
})

ipcMain.handle('dialog:selectFiles', async () => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: 'Images',
        extensions: [
          'jpg',
          'jpeg',
          'jpe',
          'jfif',
          'png',
          'webp',
          'avif',
          'tif',
          'tiff',
          'gif',
          'bmp',
          'svg'
        ]
      }
    ]
  })
  if (result.canceled || result.filePaths.length === 0) return null
  return result.filePaths
})

ipcMain.handle('dialog:selectOutputFolder', async () => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    properties: ['openDirectory', 'createDirectory']
  })
  if (result.canceled || result.filePaths.length === 0) return null
  return result.filePaths[0]
})

ipcMain.handle(
  'scan:folder',
  async (_e, folderPath: string, settings: ConversionSettings) => {
    sendProgress({
      ...batch.snapshot(),
      phase: 'scanning',
      sourceRoot: folderPath,
      logs: []
    })

    const files = await scanImages(folderPath, settings.inputFilter, (found) => {
      mainWindow?.webContents.send('conversion:scanProgress', { found })
    })

    if (files.length === 0) {
      return {
        ok: true as const,
        empty: true as const,
        snapshot: {
          ...batch.snapshot(),
          phase: 'idle' as const,
          total: 0,
          sourceRoot: folderPath,
          errorMessage: null
        }
      }
    }

    const snap = await batch.prepare(files, folderPath, {
      ...DEFAULT_SETTINGS,
      ...settings,
      concurrency: settings.concurrency || Math.min(4, Math.max(2, cpus().length - 1))
    })
    return { ok: true as const, empty: false as const, snapshot: snap }
  }
)

ipcMain.handle(
  'scan:paths',
  async (_e, paths: string[], settings: ConversionSettings) => {
    sendProgress({
      ...batch.snapshot(),
      phase: 'scanning',
      logs: []
    })

    const { root, files } = await collectFromPaths(paths, settings.inputFilter)

    if (files.length === 0) {
      return {
        ok: true as const,
        empty: true as const,
        snapshot: {
          ...batch.snapshot(),
          phase: 'idle' as const,
          total: 0,
          sourceRoot: root,
          errorMessage: null
        }
      }
    }

    const snap = await batch.prepare(files, root, {
      ...DEFAULT_SETTINGS,
      ...settings,
      concurrency: settings.concurrency || Math.min(4, Math.max(2, cpus().length - 1))
    })
    return { ok: true as const, empty: false as const, snapshot: snap }
  }
)

ipcMain.handle('conversion:start', async (_e, settings?: ConversionSettings) =>
  batch.start(false, settings)
)
ipcMain.handle('conversion:retryFailed', async (_e, settings?: ConversionSettings) =>
  batch.start(true, settings)
)
ipcMain.handle('conversion:pause', () => {
  batch.pause()
  return batch.snapshot()
})
ipcMain.handle('conversion:resume', () => {
  batch.resume()
  return batch.snapshot()
})
ipcMain.handle('conversion:cancel', () => {
  batch.cancel()
  return batch.snapshot()
})
ipcMain.handle('conversion:snapshot', () => batch.snapshot())

ipcMain.handle('shell:openPath', async (_e, targetPath: string) => {
  if (!targetPath) return
  await shell.openPath(targetPath)
})

ipcMain.handle('app:getDefaults', () => ({
  ...DEFAULT_SETTINGS,
  concurrency: Math.min(4, Math.max(2, cpus().length - 1))
}))
