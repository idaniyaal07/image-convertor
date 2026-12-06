export type OutputFormat = 'webp' | 'jpeg' | 'png' | 'avif' | 'tiff' | 'gif'

export type InputFormatFilter =
  | 'all'
  | 'jpeg'
  | 'png'
  | 'webp'
  | 'avif'
  | 'tiff'
  | 'gif'
  | 'bmp'
  | 'svg'

export const OUTPUT_FORMATS: { id: OutputFormat; label: string; ext: string }[] = [
  { id: 'webp', label: 'WebP', ext: '.webp' },
  { id: 'jpeg', label: 'JPEG', ext: '.jpg' },
  { id: 'png', label: 'PNG', ext: '.png' },
  { id: 'avif', label: 'AVIF', ext: '.avif' },
  { id: 'tiff', label: 'TIFF', ext: '.tiff' },
  { id: 'gif', label: 'GIF', ext: '.gif' }
]

export const INPUT_FILTERS: { id: InputFormatFilter; label: string }[] = [
  { id: 'all', label: 'All supported images' },
  { id: 'jpeg', label: 'JPEG / JPG' },
  { id: 'png', label: 'PNG' },
  { id: 'webp', label: 'WebP' },
  { id: 'avif', label: 'AVIF' },
  { id: 'tiff', label: 'TIFF' },
  { id: 'gif', label: 'GIF' },
  { id: 'bmp', label: 'BMP' },
  { id: 'svg', label: 'SVG' }
]

/** Extension → logical input format */
export const EXT_TO_FORMAT: Record<string, Exclude<InputFormatFilter, 'all'>> = {
  '.jpg': 'jpeg',
  '.jpeg': 'jpeg',
  '.jpe': 'jpeg',
  '.jfif': 'jpeg',
  '.png': 'png',
  '.webp': 'webp',
  '.avif': 'avif',
  '.tif': 'tiff',
  '.tiff': 'tiff',
  '.gif': 'gif',
  '.bmp': 'bmp',
  '.svg': 'svg'
}

export const SUPPORTED_INPUT_EXTS = new Set(Object.keys(EXT_TO_FORMAT))

export function getExt(filePath: string): string {
  const i = filePath.lastIndexOf('.')
  if (i < 0) return ''
  return filePath.slice(i).toLowerCase()
}

export function matchesInputFilter(filePath: string, filter: InputFormatFilter): boolean {
  const format = EXT_TO_FORMAT[getExt(filePath)]
  if (!format) return false
  if (filter === 'all') return true
  return format === filter
}

export function outputExtension(format: OutputFormat): string {
  return OUTPUT_FORMATS.find((f) => f.id === format)?.ext ?? `.${format}`
}

export function siblingFolderSuffix(format: OutputFormat): string {
  return `_${format}`
}

/** Formats where quality slider applies */
export function formatSupportsQuality(format: OutputFormat): boolean {
  return format === 'webp' || format === 'jpeg' || format === 'avif' || format === 'tiff'
}

/** Formats where lossless option applies */
export function formatSupportsLossless(format: OutputFormat): boolean {
  return format === 'webp' || format === 'avif'
}

export type ExistingFilePolicy = 'skip' | 'replace' | 'rename'
export type OutputMode = 'sibling' | 'alongside' | 'custom'

export interface ConversionSettings {
  inputFilter: InputFormatFilter
  outputFormat: OutputFormat
  quality: number
  lossless: boolean
  outputMode: OutputMode
  customOutputDir: string | null
  existingPolicy: ExistingFilePolicy
  concurrency: number
}

export const DEFAULT_SETTINGS: ConversionSettings = {
  inputFilter: 'all',
  outputFormat: 'webp',
  quality: 85,
  lossless: false,
  outputMode: 'sibling',
  customOutputDir: null,
  existingPolicy: 'skip',
  concurrency: 3
}

export interface ImageFileInfo {
  absPath: string
  relPath: string
  size: number
  inputFormat: Exclude<InputFormatFilter, 'all'>
}

export interface FailedFile {
  filename: string
  path: string
  reason: string
}

export interface ProgressSnapshot {
  phase: 'idle' | 'scanning' | 'ready' | 'converting' | 'paused' | 'complete' | 'cancelled' | 'error'
  total: number
  processed: number
  successful: number
  failed: number
  skipped: number
  alreadyConverted: number
  remaining: number
  currentFile: string | null
  percent: number
  originalBytes: number
  convertedBytes: number
  savedBytes: number
  percentSaved: number
  durationMs: number
  avgMsPerImage: number
  imagesPerSecond: number
  sourceRoot: string | null
  outputRoot: string | null
  failedFiles: FailedFile[]
  logs: string[]
  errorMessage: string | null
}

export function emptyProgress(): ProgressSnapshot {
  return {
    phase: 'idle',
    total: 0,
    processed: 0,
    successful: 0,
    failed: 0,
    skipped: 0,
    alreadyConverted: 0,
    remaining: 0,
    currentFile: null,
    percent: 0,
    originalBytes: 0,
    convertedBytes: 0,
    savedBytes: 0,
    percentSaved: 0,
    durationMs: 0,
    avgMsPerImage: 0,
    imagesPerSecond: 0,
    sourceRoot: null,
    outputRoot: null,
    failedFiles: [],
    logs: [],
    errorMessage: null
  }
}
