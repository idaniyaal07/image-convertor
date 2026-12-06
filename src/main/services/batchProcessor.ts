import { join } from 'path'
import {
  ConversionSettings,
  FailedFile,
  ImageFileInfo,
  ProgressSnapshot,
  emptyProgress
} from '../../shared/formats'
import { convertOne, configureSharp } from './converter'
import { ConversionLogger } from './logger'
import {
  countExistingOutputs,
  mapOutputPath,
  resolveOutputRoot
} from './outputPath'
import { checkDiskSpace, ensureWritableDir } from './validation'

export type ProgressListener = (snap: ProgressSnapshot) => void

export class BatchProcessor {
  private files: ImageFileInfo[] = []
  private sourceRoot = ''
  private settings: ConversionSettings | null = null
  private outputRoot = ''
  private logger = new ConversionLogger()
  private listener: ProgressListener | null = null

  private phase: ProgressSnapshot['phase'] = 'idle'
  private pauseRequested = false
  private cancelRequested = false
  private running = false

  private successful = 0
  private failed = 0
  private skipped = 0
  private processed = 0
  private originalBytes = 0
  private convertedBytes = 0
  private startTime = 0
  private endTime = 0
  private currentFile: string | null = null
  private failedFiles: FailedFile[] = []
  private alreadyConverted = 0
  private queue: ImageFileInfo[] = []
  private errorMessage: string | null = null

  setListener(fn: ProgressListener | null): void {
    this.listener = fn
  }

  getLogger(): ConversionLogger {
    return this.logger
  }

  snapshot(): ProgressSnapshot {
    const total = this.files.length
    const durationMs =
      this.startTime === 0
        ? 0
        : (this.endTime || Date.now()) - this.startTime
    const doneWork = this.successful + this.failed + this.skipped
    const avgMsPerImage = doneWork > 0 ? durationMs / doneWork : 0
    const imagesPerSecond = durationMs > 0 ? (doneWork / durationMs) * 1000 : 0
    const savedBytes = Math.max(0, this.originalBytes - this.convertedBytes)
    const percentSaved =
      this.originalBytes > 0 ? (savedBytes / this.originalBytes) * 100 : 0

    return {
      phase: this.phase,
      total,
      processed: this.processed,
      successful: this.successful,
      failed: this.failed,
      skipped: this.skipped,
      alreadyConverted: this.alreadyConverted,
      remaining: Math.max(0, total - this.alreadyConverted - (this.phase === 'ready' ? 0 : this.processed - this.skipped)),
      currentFile: this.currentFile,
      percent: total > 0 ? (this.processed / total) * 100 : 0,
      originalBytes: this.originalBytes,
      convertedBytes: this.convertedBytes,
      savedBytes,
      percentSaved,
      durationMs,
      avgMsPerImage,
      imagesPerSecond,
      sourceRoot: this.sourceRoot || null,
      outputRoot: this.outputRoot || null,
      failedFiles: [...this.failedFiles],
      logs: this.logger.getLines(),
      errorMessage: this.errorMessage
    }
  }

  private emit(): void {
    this.listener?.(this.snapshot())
  }

  async prepare(
    files: ImageFileInfo[],
    sourceRoot: string,
    settings: ConversionSettings
  ): Promise<ProgressSnapshot> {
    this.files = files
    this.sourceRoot = sourceRoot
    this.settings = settings
    this.outputRoot = resolveOutputRoot(sourceRoot, settings)
    this.resetCounters()
    this.phase = 'ready'
    this.errorMessage = null

    this.logger.clear()
    this.logger.log(`Found ${files.length.toLocaleString()} images`)
    this.logger.log(`Output: ${this.outputRoot}`)
    this.logger.log(`Format: ${settings.outputFormat}${settings.lossless ? ' (lossless)' : ` @ ${settings.quality}%`}`)

    this.alreadyConverted = await countExistingOutputs(
      files,
      sourceRoot,
      this.outputRoot,
      settings.outputFormat,
      settings.outputMode
    )

    if (this.alreadyConverted > 0) {
      this.logger.log(
        `Already converted: ${this.alreadyConverted.toLocaleString()} (will ${settings.existingPolicy === 'skip' ? 'skip' : settings.existingPolicy})`
      )
    }

    this.emit()
    return this.snapshot()
  }

  async start(
    onlyFailed = false,
    settingsOverride?: ConversionSettings
  ): Promise<ProgressSnapshot> {
    if (this.running) return this.snapshot()
    if (this.files.length === 0) {
      this.phase = 'error'
      this.errorMessage = 'No images to convert'
      this.emit()
      return this.snapshot()
    }

    if (settingsOverride) {
      this.settings = settingsOverride
      this.outputRoot = resolveOutputRoot(this.sourceRoot, settingsOverride)
      this.alreadyConverted = await countExistingOutputs(
        this.files,
        this.sourceRoot,
        this.outputRoot,
        settingsOverride.outputFormat,
        settingsOverride.outputMode
      )
    }

    if (!this.settings) {
      this.phase = 'error'
      this.errorMessage = 'Missing conversion settings'
      this.emit()
      return this.snapshot()
    }

    configureSharp()
    this.pauseRequested = false
    this.cancelRequested = false
    this.running = true
    this.phase = 'converting'
    this.startTime = Date.now()
    this.endTime = 0
    this.errorMessage = null

    if (!onlyFailed) {
      this.resetCounters(false)
      this.queue = [...this.files]
    } else {
      const failedPaths = new Set(this.failedFiles.map((f) => f.path))
      this.queue = this.files.filter((f) => failedPaths.has(f.absPath))
      this.failedFiles = []
      this.failed = 0
      this.logger.log(`Retrying ${this.queue.length} failed file(s)...`)
    }

    try {
      await ensureWritableDir(this.outputRoot)
      const totalIn = this.queue.reduce((s, f) => s + f.size, 0)
      const disk = await checkDiskSpace(this.outputRoot, totalIn)
      if (!disk.ok) {
        this.phase = 'error'
        this.errorMessage = disk.reason
        this.logger.log(`Error: ${disk.reason}`)
        this.running = false
        this.emit()
        return this.snapshot()
      }

      await this.logger.openFile(join(this.outputRoot, 'conversion.log'))
      this.logger.log(
        onlyFailed ? 'Retrying failed conversions...' : 'Starting conversion...'
      )
      this.emit()

      await this.runQueue()

      if (this.cancelRequested) {
        this.phase = 'cancelled'
        this.logger.log('Conversion cancelled')
      } else {
        this.phase = 'complete'
        this.logger.log('Conversion completed')
      }
    } catch (err) {
      this.phase = 'error'
      this.errorMessage = err instanceof Error ? err.message : String(err)
      this.logger.log(`Fatal: ${this.errorMessage}`)
    } finally {
      this.endTime = Date.now()
      this.running = false
      this.currentFile = null
      this.logger.closeFile()
      this.emit()
    }

    return this.snapshot()
  }

  pause(): void {
    if (this.phase === 'converting') {
      this.pauseRequested = true
      this.phase = 'paused'
      this.logger.log('Paused')
      this.emit()
    }
  }

  resume(): void {
    if (this.phase === 'paused') {
      this.pauseRequested = false
      this.phase = 'converting'
      this.logger.log('Resumed')
      this.emit()
    }
  }

  cancel(): void {
    this.cancelRequested = true
    this.pauseRequested = false
    if (this.phase === 'paused') {
      this.phase = 'cancelled'
      this.running = false
      this.logger.log('Conversion cancelled')
      this.emit()
    } else {
      this.logger.log('Cancel requested...')
      this.emit()
    }
  }

  private resetCounters(clearFailed = true): void {
    this.successful = 0
    this.failed = 0
    this.skipped = 0
    this.processed = 0
    this.originalBytes = 0
    this.convertedBytes = 0
    this.currentFile = null
    if (clearFailed) this.failedFiles = []
  }

  private async runQueue(): Promise<void> {
    const settings = this.settings!
    const concurrency = Math.max(1, Math.min(8, settings.concurrency || 3))
    let lastEmit = 0

    const workers = Array.from({ length: concurrency }, () => this.worker(() => {
      const now = Date.now()
      if (now - lastEmit >= 250) {
        lastEmit = now
        this.emit()
      }
    }))

    await Promise.all(workers)
    this.emit()
  }

  private async worker(onTick: () => void): Promise<void> {
    const settings = this.settings!

    while (true) {
      if (this.cancelRequested) return

      while (this.pauseRequested && !this.cancelRequested) {
        await sleep(100)
      }
      if (this.cancelRequested) return

      const file = this.queue.shift()
      if (!file) return

      this.currentFile = file.relPath
      const outPath = mapOutputPath(
        file,
        this.sourceRoot,
        this.outputRoot,
        settings.outputFormat,
        settings.outputMode
      )

      const result = await convertOne(file.absPath, outPath, settings, file.size)

      this.processed += 1

      if (result.status === 'success') {
        this.successful += 1
        this.originalBytes += result.bytesIn
        this.convertedBytes += result.bytesOut
        // Avoid flooding: only log every Nth success into UI logger occasionally
        if (this.successful <= 5 || this.successful % 100 === 0) {
          this.logger.log(`Converted: ${file.relPath}`)
        }
      } else if (result.status === 'skipped') {
        this.skipped += 1
        if (this.skipped <= 5 || this.skipped % 100 === 0) {
          this.logger.log(`Skipped: ${file.relPath}`)
        }
      } else {
        this.failed += 1
        this.failedFiles.push({
          filename: file.relPath.split('/').pop() || file.relPath,
          path: file.absPath,
          reason: result.reason || 'Unknown error'
        })
        this.logger.log(`Failed: ${file.relPath} — ${result.reason}`)
      }

      onTick()
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}
