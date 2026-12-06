import { createWriteStream, type WriteStream } from 'fs'
import { mkdir } from 'fs/promises'
import { dirname } from 'path'

const UI_LOG_LIMIT = 40

export class ConversionLogger {
  private lines: string[] = []
  private stream: WriteStream | null = null
  private onChange: ((lines: string[]) => void) | null = null

  setListener(fn: ((lines: string[]) => void) | null): void {
    this.onChange = fn
  }

  async openFile(logPath: string): Promise<void> {
    await mkdir(dirname(logPath), { recursive: true })
    this.stream = createWriteStream(logPath, { flags: 'a' })
  }

  closeFile(): void {
    this.stream?.end()
    this.stream = null
  }

  clear(): void {
    this.lines = []
    this.emit()
  }

  log(message: string): void {
    const stamp = new Date().toLocaleTimeString('en-GB', { hour12: false })
    const line = `[${stamp}] ${message}`
    this.lines.push(line)
    if (this.lines.length > UI_LOG_LIMIT) {
      this.lines = this.lines.slice(-UI_LOG_LIMIT)
    }
    this.stream?.write(line + '\n')
    this.emit()
  }

  getLines(): string[] {
    return [...this.lines]
  }

  private emit(): void {
    this.onChange?.(this.getLines())
  }
}
