import { access, constants, mkdir, open, stat } from 'fs/promises'
import { dirname } from 'path'

/** JPEG SOI */
const JPEG = Buffer.from([0xff, 0xd8, 0xff])
/** PNG signature */
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
/** GIF */
const GIF87 = Buffer.from('GIF87a')
const GIF89 = Buffer.from('GIF89a')
/** BMP */
const BMP = Buffer.from('BM')
/** TIFF little / big endian */
const TIFF_LE = Buffer.from([0x49, 0x49, 0x2a, 0x00])
const TIFF_BE = Buffer.from([0x4d, 0x4d, 0x00, 0x2a])
/** WebP: RIFF....WEBP */
/** AVIF: ftyp....avif / avis */

export async function assertReadable(filePath: string): Promise<void> {
  await access(filePath, constants.R_OK)
}

export async function ensureWritableDir(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true })
  await access(dir, constants.W_OK)
}

export async function readHeader(filePath: string, bytes = 32): Promise<Buffer> {
  const fh = await open(filePath, 'r')
  try {
    const buf = Buffer.alloc(bytes)
    const { bytesRead } = await fh.read(buf, 0, bytes, 0)
    return buf.subarray(0, bytesRead)
  } finally {
    await fh.close()
  }
}

export function detectImageKind(header: Buffer): string | null {
  if (header.length >= 3 && header.subarray(0, 3).equals(JPEG)) return 'jpeg'
  if (header.length >= 8 && header.subarray(0, 8).equals(PNG)) return 'png'
  if (header.length >= 6 && (header.subarray(0, 6).equals(GIF87) || header.subarray(0, 6).equals(GIF89))) {
    return 'gif'
  }
  if (header.length >= 2 && header.subarray(0, 2).equals(BMP)) return 'bmp'
  if (
    header.length >= 4 &&
    (header.subarray(0, 4).equals(TIFF_LE) || header.subarray(0, 4).equals(TIFF_BE))
  ) {
    return 'tiff'
  }
  if (header.length >= 12 && header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP') {
    return 'webp'
  }
  // ISO BMFF (AVIF / HEIF)
  if (header.length >= 12 && header.toString('ascii', 4, 8) === 'ftyp') {
    const brand = header.toString('ascii', 8, 12)
    if (brand === 'avif' || brand === 'avis' || brand === 'mif1' || brand === 'msf1' || brand === 'heic' || brand === 'heif') {
      return brand.startsWith('avi') ? 'avif' : 'heif'
    }
  }
  // SVG is text — check for <svg or <?xml
  const text = header.toString('utf8').trimStart().toLowerCase()
  if (text.startsWith('<svg') || text.startsWith('<?xml') || text.startsWith('<!doctype svg')) {
    return 'svg'
  }
  return null
}

export async function validateImageFile(filePath: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    await assertReadable(filePath)
    const st = await stat(filePath)
    if (st.size === 0) return { ok: false, reason: 'Empty file' }
    if (st.size > 500 * 1024 * 1024) {
      // Soft cap warning path — still attempt, Sharp will limit pixels
    }
    const header = await readHeader(filePath)
    const kind = detectImageKind(header)
    if (!kind) return { ok: false, reason: 'Not a recognized image (invalid header)' }
    return { ok: true }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (msg.includes('EACCES') || msg.includes('EPERM')) {
      return { ok: false, reason: 'Permission denied' }
    }
    if (msg.includes('ENOENT')) return { ok: false, reason: 'File not found' }
    return { ok: false, reason: msg }
  }
}

export async function checkDiskSpace(
  targetDir: string,
  neededBytes: number
): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    // Node 18.15+ / 22: fs.statfs
    const { statfs } = await import('fs/promises')
    await mkdir(targetDir, { recursive: true })
    const info = await statfs(targetDir)
    const free = Number(info.bavail) * Number(info.bsize)
    // Require headroom: estimated output ~ same as input worst-case + 100MB
    if (free < neededBytes * 0.2 + 100 * 1024 * 1024) {
      return {
        ok: false,
        reason: `Low disk space (${formatBytes(free)} free). Free more space before converting.`
      }
    }
    return { ok: true }
  } catch {
    // If statfs unavailable, skip check rather than blocking
    return { ok: true }
  }
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(2)} MB`
  return `${(n / 1024 ** 3).toFixed(2)} GB`
}
