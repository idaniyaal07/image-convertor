import type { ConvertorAPI } from '../preload/index'

declare global {
  interface Window {
    convertor: ConvertorAPI
  }
}

export {}
