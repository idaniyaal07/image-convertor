/**
 * Headless fixture tests for the conversion pipeline (no Electron UI).
 */
import { mkdir, writeFile, readFile, rm, access } from 'fs/promises'
import { join } from 'path'
import sharp from 'sharp'
import { convertOne, configureSharp } from '../src/main/services/converter'
import { scanImages } from '../src/main/services/scanner'
import { BatchProcessor } from '../src/main/services/batchProcessor'
import { DEFAULT_SETTINGS, ConversionSettings } from '../src/shared/formats'

const ROOT = join(process.cwd(), 'fixtures')
const OUT = join(process.cwd(), 'test-out')

async function exists(p: string): Promise<boolean> {
  try {
    await access(p)
    return true
  } catch {
    return false
  }
}

async function setup(): Promise<void> {
  await rm(ROOT, { recursive: true, force: true })
  await rm(OUT, { recursive: true, force: true })
  await mkdir(join(ROOT, '2025', 'trip'), { recursive: true })
  await mkdir(join(ROOT, 'special'), { recursive: true })

  await sharp({
    create: { width: 64, height: 48, channels: 3, background: { r: 200, g: 40, b: 40 } }
  })
    .jpeg({ quality: 90 })
    .toFile(join(ROOT, 'one.jpg'))

  await sharp({
    create: { width: 80, height: 60, channels: 3, background: { r: 40, g: 120, b: 200 } }
  })
    .jpeg()
    .toFile(join(ROOT, 'two.JPEG'))

  await sharp({
    create: { width: 50, height: 50, channels: 4, background: { r: 20, g: 180, b: 90, alpha: 1 } }
  })
    .png()
    .toFile(join(ROOT, '2025', 'trip', 'nested.png'))

  await sharp({
    create: { width: 40, height: 40, channels: 3, background: { r: 255, g: 200, b: 0 } }
  })
    .webp()
    .toFile(join(ROOT, 'special', 'фото space.webp'))

  await writeFile(join(ROOT, 'not-an-image.jpg'), 'this is not jpeg data')
  await writeFile(join(ROOT, 'readme.txt'), 'ignore me')

  // Existing webp for skip test
  await mkdir(join(ROOT + '_webp'), { recursive: true })
  await sharp({
    create: { width: 8, height: 8, channels: 3, background: { r: 1, g: 1, b: 1 } }
  })
    .webp()
    .toFile(join(ROOT + '_webp', 'one.webp'))
}

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(`FAIL: ${msg}`)
  console.log(`  ✓ ${msg}`)
}

async function testScan(): Promise<void> {
  console.log('\n[scan]')
  const all = await scanImages(ROOT, 'all')
  assert(all.length >= 4, `found ${all.length} images (all filter)`)
  const jpgs = await scanImages(ROOT, 'jpeg')
  assert(jpgs.some((f) => f.relPath.toLowerCase().endsWith('.jpg')), 'jpeg filter includes .jpg')
  assert(jpgs.every((f) => f.inputFormat === 'jpeg'), 'jpeg filter only jpeg')
  const emptyish = await scanImages(ROOT, 'avif')
  assert(emptyish.length === 0, 'avif filter finds none')
}

async function testConvertFormats(): Promise<void> {
  console.log('\n[convert formats]')
  configureSharp()
  const settings: ConversionSettings = {
    ...DEFAULT_SETTINGS,
    outputFormat: 'webp',
    quality: 80,
    existingPolicy: 'replace'
  }

  const r1 = await convertOne(
    join(ROOT, 'one.jpg'),
    join(OUT, 'one.webp'),
    settings
  )
  assert(r1.status === 'success', 'jpg → webp')
  assert(await exists(join(OUT, 'one.webp')), 'webp file exists')

  const r2 = await convertOne(
    join(ROOT, '2025', 'trip', 'nested.png'),
    join(OUT, 'nested.jpeg'),
    { ...settings, outputFormat: 'jpeg', quality: 85 }
  )
  assert(r2.status === 'success', 'png → jpeg')

  const r3 = await convertOne(
    join(ROOT, 'special', 'фото space.webp'),
    join(OUT, 'unicode.png'),
    { ...settings, outputFormat: 'png' }
  )
  assert(r3.status === 'success', 'unicode webp → png')

  const bad = await convertOne(
    join(ROOT, 'not-an-image.jpg'),
    join(OUT, 'bad.webp'),
    settings
  )
  assert(bad.status === 'failed', 'corrupt jpg fails gracefully')
}

async function testSkipAndSafety(): Promise<void> {
  console.log('\n[skip / safety]')
  const before = await readFile(join(ROOT, 'one.jpg'))
  const settings: ConversionSettings = {
    ...DEFAULT_SETTINGS,
    outputFormat: 'webp',
    existingPolicy: 'skip',
    outputMode: 'sibling'
  }

  const skip = await convertOne(
    join(ROOT, 'one.jpg'),
    join(ROOT + '_webp', 'one.webp'),
    settings
  )
  assert(skip.status === 'skipped', 'existing webp skipped')

  const after = await readFile(join(ROOT, 'one.jpg'))
  assert(Buffer.compare(before, after) === 0, 'original jpg untouched')

  const refuse = await convertOne(
    join(ROOT, 'one.jpg'),
    join(ROOT, 'one.jpg'),
    { ...settings, existingPolicy: 'replace', outputFormat: 'jpeg' }
  )
  assert(refuse.status === 'failed', 'refuses to overwrite original')
}

async function testBatch(): Promise<void> {
  console.log('\n[batch]')
  const files = await scanImages(ROOT, 'all')
  const batch = new BatchProcessor()
  const settings: ConversionSettings = {
    ...DEFAULT_SETTINGS,
    outputFormat: 'webp',
    quality: 75,
    existingPolicy: 'rename',
    outputMode: 'custom',
    customOutputDir: join(OUT, 'batch'),
    concurrency: 2
  }
  await batch.prepare(files, ROOT, settings)
  const snap = await batch.start(false)
  assert(snap.phase === 'complete', 'batch completed')
  assert(snap.successful + snap.failed + snap.skipped === snap.total, 'counts add up')
  assert(snap.failed >= 1, 'corrupt file counted as failed')
  assert(snap.successful >= 3, `converted ${snap.successful}`)
  console.log(
    `  stats: ok=${snap.successful} fail=${snap.failed} skip=${snap.skipped} ` +
      `${(snap.durationMs / 1000).toFixed(2)}s`
  )
}

async function main(): Promise<void> {
  console.log('Setting up fixtures…')
  await setup()
  await testScan()
  await testConvertFormats()
  await testSkipAndSafety()
  await testBatch()
  console.log('\nAll fixture tests passed.')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
