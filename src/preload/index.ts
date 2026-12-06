import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { ConversionSettings, ProgressSnapshot } from '../shared/formats'

export interface ConvertorAPI {
  selectFolder: () => Promise<string | null>
  selectFiles: () => Promise<string[] | null>
  selectOutputFolder: () => Promise<string | null>
  scanFolder: (
    folderPath: string,
    settings: ConversionSettings
  ) => Promise<{ ok: true; empty: boolean; snapshot: ProgressSnapshot }>
  scanPaths: (
    paths: string[],
    settings: ConversionSettings
  ) => Promise<{ ok: true; empty: boolean; snapshot: ProgressSnapshot }>
  start: (settings?: ConversionSettings) => Promise<ProgressSnapshot>
  retryFailed: (settings?: ConversionSettings) => Promise<ProgressSnapshot>
  pause: () => Promise<ProgressSnapshot>
  resume: () => Promise<ProgressSnapshot>
  cancel: () => Promise<ProgressSnapshot>
  snapshot: () => Promise<ProgressSnapshot>
  openPath: (path: string) => Promise<void>
  getDefaults: () => Promise<ConversionSettings>
  getPathForFile: (file: File) => string
  onProgress: (cb: (snap: ProgressSnapshot) => void) => () => void
  onScanProgress: (cb: (data: { found: number }) => void) => () => void
}

const api: ConvertorAPI = {
  selectFolder: () => ipcRenderer.invoke('dialog:selectFolder'),
  selectFiles: () => ipcRenderer.invoke('dialog:selectFiles'),
  selectOutputFolder: () => ipcRenderer.invoke('dialog:selectOutputFolder'),
  scanFolder: (folderPath, settings) =>
    ipcRenderer.invoke('scan:folder', folderPath, settings),
  scanPaths: (paths, settings) => ipcRenderer.invoke('scan:paths', paths, settings),
  start: (settings) => ipcRenderer.invoke('conversion:start', settings),
  retryFailed: (settings) => ipcRenderer.invoke('conversion:retryFailed', settings),
  pause: () => ipcRenderer.invoke('conversion:pause'),
  resume: () => ipcRenderer.invoke('conversion:resume'),
  cancel: () => ipcRenderer.invoke('conversion:cancel'),
  snapshot: () => ipcRenderer.invoke('conversion:snapshot'),
  openPath: (path) => ipcRenderer.invoke('shell:openPath', path),
  getDefaults: () => ipcRenderer.invoke('app:getDefaults'),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  onProgress: (cb) => {
    const handler = (_: Electron.IpcRendererEvent, snap: ProgressSnapshot) => cb(snap)
    ipcRenderer.on('conversion:progress', handler)
    return () => ipcRenderer.removeListener('conversion:progress', handler)
  },
  onScanProgress: (cb) => {
    const handler = (_: Electron.IpcRendererEvent, data: { found: number }) => cb(data)
    ipcRenderer.on('conversion:scanProgress', handler)
    return () => ipcRenderer.removeListener('conversion:scanProgress', handler)
  }
}

contextBridge.exposeInMainWorld('convertor', api)
