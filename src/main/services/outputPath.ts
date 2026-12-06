import { access, constants } from 'fs/promises'
import { basename, dirname, extname, join, parse } from 'path'
import {
  ConversionSettings,
  ImageFileInfo,
  OutputFormat,
  outputExtension,
  siblingFolderSuffix
} from '../../shared/formats'

export function resolveOutputRoot(
  sourceRoot: string,
  settings: ConversionSettings
): string {
  if (settings.outputMode === 'alongside') {
    return sourceRoot
  }
  if (settings.outputMode === 'custom' && settings.customOutputDir) {
    return settings.customOutputDir
  }
  // sibling: photos → photos_webp
  const parent = dirname(sourceRoot)
  const name = basename(sourceRoot)
  return join(parent, `${name}${siblingFolderSuffix(settings.outputFormat)}`)
}

export function mapOutputPath(
  file: ImageFileInfo,
  sourceRoot: string,
  outputRoot: string,
  format: OutputFormat,
  outputMode: ConversionSettings['outputMode']
): string {
  const ext = outputExtension(format)
  const baseName = parse(file.relPath).name
  const relDir = dirname(file.relPath)

  if (outputMode === 'alongside') {
    const dir = dirname(file.absPath)
    return join(dir, `${parse(file.absPath).name}${ext}`)
  }

  const destDir = relDir === '.' ? outputRoot : join(outputRoot, relDir)
  return join(destDir, `${baseName}${ext}`)
}

export async function applyExistingPolicy(
  desiredPath: string,
  policy: ConversionSettings['existingPolicy']
): Promise<{ action: 'write' | 'skip'; path: string }> {
  const exists = await pathExists(desiredPath)
  if (!exists) return { action: 'write', path: desiredPath }

  if (policy === 'skip') return { action: 'skip', path: desiredPath }
  if (policy === 'replace') return { action: 'write', path: desiredPath }

  // rename: name (1).ext, name (2).ext, ...
  const { dir, name, ext } = parse(desiredPath)
  let i = 1
  while (true) {
    const candidate = join(dir, `${name} (${i})${ext}`)
    if (!(await pathExists(candidate))) {
      return { action: 'write', path: candidate }
    }
    i += 1
    if (i > 10_000) throw new Error('Could not find unique filename')
  }
}

export async function countExistingOutputs(
  files: ImageFileInfo[],
  sourceRoot: string,
  outputRoot: string,
  format: OutputFormat,
  outputMode: ConversionSettings['outputMode']
): Promise<number> {
  let count = 0
  for (const file of files) {
    const out = mapOutputPath(file, sourceRoot, outputRoot, format, outputMode)
    if (await pathExists(out)) count += 1
  }
  return count
}

async function pathExists(p: string): Promise<boolean> {
  try {
    await access(p, constants.F_OK)
    return true
  } catch {
    return false
  }
}

export function isSamePath(a: string, b: string): boolean {
  return a.replace(/\\/g, '/').toLowerCase() === b.replace(/\\/g, '/').toLowerCase()
}

/** Safety: never write over the original input file */
export function wouldOverwriteOriginal(inputPath: string, outputPath: string): boolean {
  return isSamePath(inputPath, outputPath)
}
