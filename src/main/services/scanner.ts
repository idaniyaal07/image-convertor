import { readdir, stat } from 'fs/promises'
import { join, relative, basename } from 'path'
import {
  EXT_TO_FORMAT,
  InputFormatFilter,
  ImageFileInfo,
  matchesInputFilter,
  getExt
} from '../../shared/formats'

export async function scanImages(
  rootPath: string,
  filter: InputFormatFilter,
  onProgress?: (found: number) => void
): Promise<ImageFileInfo[]> {
  const results: ImageFileInfo[] = []
  await walk(rootPath, rootPath, filter, results, onProgress)
  results.sort((a, b) => a.relPath.localeCompare(b.relPath))
  return results
}

export async function collectFromPaths(
  paths: string[],
  filter: InputFormatFilter
): Promise<{ root: string; files: ImageFileInfo[] }> {
  const files: ImageFileInfo[] = []
  let commonRoot = ''

  for (const p of paths) {
    const s = await stat(p)
    if (s.isDirectory()) {
      if (!commonRoot) commonRoot = p
      const nested = await scanImages(p, filter)
      files.push(...nested)
    } else if (s.isFile() && matchesInputFilter(p, filter)) {
      if (!commonRoot) commonRoot = dirnameSafe(p)
      const format = EXT_TO_FORMAT[getExt(p)]
      if (!format) continue
      files.push({
        absPath: p,
        relPath: basename(p),
        size: s.size,
        inputFormat: format
      })
    }
  }

  // Dedupe by absPath
  const seen = new Set<string>()
  const unique = files.filter((f) => {
    if (seen.has(f.absPath)) return false
    seen.add(f.absPath)
    return true
  })

  return { root: commonRoot || dirnameSafe(paths[0] ?? ''), files: unique }
}

async function walk(
  root: string,
  dir: string,
  filter: InputFormatFilter,
  out: ImageFileInfo[],
  onProgress?: (found: number) => void
): Promise<void> {
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return
  }

  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      // Skip common junk / our own output folders
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue
      await walk(root, full, filter, out, onProgress)
    } else if (entry.isFile() && matchesInputFilter(full, filter)) {
      try {
        const s = await stat(full)
        const format = EXT_TO_FORMAT[getExt(full)]
        if (!format) continue
        out.push({
          absPath: full,
          relPath: relative(root, full).replace(/\\/g, '/'),
          size: s.size,
          inputFormat: format
        })
        if (out.length % 200 === 0) onProgress?.(out.length)
      } catch {
        // unreadable file — skip during scan
      }
    }
  }
}

function dirnameSafe(p: string): string {
  const i = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'))
  return i >= 0 ? p.slice(0, i) : p
}
