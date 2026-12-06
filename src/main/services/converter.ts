import sharp from 'sharp'
import { cpus } from 'os'
import { mkdir, stat } from 'fs/promises'
import { dirname } from 'path'
import { ConversionSettings, OutputFormat } from '../../shared/formats'
import { applyExistingPolicy, wouldOverwriteOriginal } from './outputPath'
import { validateImageFile } from './validation'

export interface ConvertResult {
  status: 'success' | 'skipped' | 'failed'
  inputPath: string
  outputPath: string | null
  bytesIn: number
  bytesOut: number
  reason?: string
}

let sharpConfigured = false

export function configureSharp(): void {
  if (sharpConfigured) return
  sharp.cache(false)
  sharp.concurrency(Math.max(1, cpus().length))
  sharpConfigured = true
}

export async function convertOne(
  inputPath: string,
  desiredOutputPath: string,
  settings: ConversionSettings,
  bytesInHint?: number
): Promise<ConvertResult> {
  configureSharp()

  const validation = await validateImageFile(inputPath)
  if (!validation.ok) {
    return {
      status: 'failed',
      inputPath,
      outputPath: null,
      bytesIn: bytesInHint ?? 0,
      bytesOut: 0,
      reason: validation.reason
    }
  }

  let bytesIn = bytesInHint ?? 0
  if (!bytesIn) {
    try {
      bytesIn = (await stat(inputPath)).size
    } catch {
      bytesIn = 0
    }
  }

  try {
    const resolved = await applyExistingPolicy(desiredOutputPath, settings.existingPolicy)
    if (resolved.action === 'skip') {
      return {
        status: 'skipped',
        inputPath,
        outputPath: resolved.path,
        bytesIn,
        bytesOut: 0,
        reason: 'Output already exists'
      }
    }

    if (wouldOverwriteOriginal(inputPath, resolved.path)) {
      return {
        status: 'failed',
        inputPath,
        outputPath: null,
        bytesIn,
        bytesOut: 0,
        reason: 'Refusing to overwrite the original file'
      }
    }

    await mkdir(dirname(resolved.path), { recursive: true })

    const pipeline = sharp(inputPath, {
      failOn: 'error',
      limitInputPixels: 268_402_689, // ~16384^2
      animated: settings.outputFormat === 'gif' || settings.outputFormat === 'webp'
    })
      .rotate() // apply EXIF orientation to pixels
      .withMetadata() // keep ICC/density when present; orientation already baked in

    applyEncoder(pipeline, settings.outputFormat, settings.quality, settings.lossless)

    await pipeline.toFile(resolved.path)

    let bytesOut = 0
    try {
      bytesOut = (await stat(resolved.path)).size
    } catch {
      /* ignore */
    }

    return {
      status: 'success',
      inputPath,
      outputPath: resolved.path,
      bytesIn,
      bytesOut
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return {
      status: 'failed',
      inputPath,
      outputPath: null,
      bytesIn,
      bytesOut: 0,
      reason: sanitizeSharpError(msg)
    }
  }
}

function applyEncoder(
  pipeline: sharp.Sharp,
  format: OutputFormat,
  quality: number,
  lossless: boolean
): void {
  const q = Math.min(100, Math.max(1, Math.round(quality)))

  switch (format) {
    case 'webp':
      pipeline.webp({
        quality: lossless ? 100 : q,
        lossless,
        effort: 4
      })
      break
    case 'jpeg':
      pipeline.jpeg({
        quality: q,
        mozjpeg: true
      })
      break
    case 'png':
      pipeline.png({
        compressionLevel: 8,
        effort: 7
      })
      break
    case 'avif':
      pipeline.avif({
        quality: lossless ? 100 : q,
        lossless,
        effort: 4
      })
      break
    case 'tiff':
      pipeline.tiff({
        quality: q,
        compression: 'lzw'
      })
      break
    case 'gif':
      pipeline.gif({
        effort: 7
      })
      break
  }
}

function sanitizeSharpError(msg: string): string {
  if (/Input file is missing/i.test(msg)) return 'File not found'
  if (/unsupported image format|Input buffer has corrupt|VipsJpeg/i.test(msg)) {
    return 'Corrupted or unsupported image data'
  }
  if (/EACCES|EPERM|permission/i.test(msg)) return 'Permission denied'
  if (/ENOSPC/i.test(msg)) return 'Disk full'
  if (/limitInputPixels|too large/i.test(msg)) return 'Image too large'
  return msg.slice(0, 200)
}
