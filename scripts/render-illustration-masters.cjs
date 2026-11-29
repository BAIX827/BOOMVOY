// Run with Node.js and sharp installed to regenerate PNGs from the editable SVGs.
const fs = require('node:fs/promises')
const path = require('node:path')
const sharp = require('sharp')

async function renderMasters() {
  const root = path.resolve(__dirname, '..')
  const manifest = JSON.parse(await fs.readFile(path.join(root, 'docs/illustration-generation.json'), 'utf8'))
  const output = path.join(root, 'output/illustration-masters')
  await fs.mkdir(output, { recursive: true })
  for (const asset of manifest.assets) {
    if (!asset.vector) continue
    const file = path.join(output, `${asset.id}-v${asset.version}.png`)
    const bytes = await sharp(path.join(root, asset.vector), { density: 144 }).png().toBuffer()
    await fs.writeFile(file + '.tmp', bytes)
    await fs.rename(file + '.tmp', file)
  }
}

renderMasters().catch(error => {
  console.error(error)
  process.exitCode = 1
})
