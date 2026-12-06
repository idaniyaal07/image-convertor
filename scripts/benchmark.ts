/**
 * Generate N small JPEGs and convert to WebP — measures throughput & memory.
 */
import { mkdir, rm, writeFile } from 'fs/promises'
import { join } from 'path'
import sharp from 'sharp'
import { BatchProcessor } from '../src/main/services/batchProcessor'
import { scanImages } from '../src/main/services/scanner'
import { DEFAULT_SETTINGS } from '../src/shared/formats'

const COUNT = Number(process.argv[2] || 2000)
const ROOT = join(process.cwd(), 'fixtures', 'bench')
const OUT = join(process.cwd(), 'bench-out')

async function main(): Promise<void> {
  console.log(`Generating ${COUNT} JPEG fixtures…`)
  await rm(ROOT, { recursive: true, force: true })
  await rm(OUT, { recursive: true, force: true })
  await mkdir(ROOT, { recursive: true })

  const base = await sharp({
    create: { width: 120, height: 90, channels: 3, background: { r: 90, g: 140, b: 200 } }
  })
    .jpeg({ quality: 85 })
    .toBuffer()

  const batchSize = 200
  for (let i = 0; i < COUNT; i += batchSize) {
    const end = Math.min(COUNT, i + batchSize)
    await Promise.all(
      Array.from({ length: end - i }, async (_, j) => {
        const n = i + j
        const dir = join(ROOT, `bucket_${Math.floor(n / 500)}`)
        await mkdir(dir, { recursive: true })
        await writeFile(join(dir, `img_${String(n).padStart(5, '0')}.jpg`), base)
      })
    )
    if ((i / batchSize) % 5 === 0) process.stdout.write(`.`)
  }
  console.log('\nScanning…')
  const files = await scanImages(ROOT, 'jpeg')
  console.log(`Found ${files.length}`)

  const memBefore = process.memoryUsage().rss
  const processor = new BatchProcessor()
  await processor.prepare(files, ROOT, {
    ...DEFAULT_SETTINGS,
    inputFilter: 'jpeg',
    outputFormat: 'webp',
    quality: 80,
    outputMode: 'custom',
    customOutputDir: OUT,
    existingPolicy: 'skip',
    concurrency: 3
  })

  console.log('Converting…')
  const snap = await processor.start(false)
  const memAfter = process.memoryUsage().rss

  console.log('\n--- Benchmark ---')
  console.log(`Total:      ${snap.total}`)
  console.log(`Success:    ${snap.successful}`)
  console.log(`Failed:     ${snap.failed}`)
  console.log(`Duration:   ${(snap.durationMs / 1000).toFixed(2)}s`)
  console.log(`Speed:      ${snap.imagesPerSecond.toFixed(1)} img/s`)
  console.log(`RSS before: ${(memBefore / 1024 / 1024).toFixed(1)} MB`)
  console.log(`RSS after:  ${(memAfter / 1024 / 1024).toFixed(1)} MB`)

  // Resume / skip test
  console.log('\nRe-run (skip existing)…')
  const t0 = Date.now()
  const snap2 = await processor.start(false)
  console.log(
    `Second pass: skipped=${snap2.skipped} success=${snap2.successful} in ${((Date.now() - t0) / 1000).toFixed(2)}s`
  )

  if (snap.successful !== snap.total) {
    console.error('Benchmark conversion incomplete')
    process.exit(1)
  }
  if (snap2.skipped !== snap.total) {
    console.error('Skip recovery failed')
    process.exit(1)
  }
  console.log('Benchmark OK')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
