import sharp from 'sharp'
import { readFile } from 'node:fs/promises'

const mark = await readFile('public/mark.svg')
for (const size of [180, 192, 512]) {
  const overlay = await sharp(mark, { density: 1024 }).resize(Math.round(size * .72)).png().toBuffer()
  await sharp({ create: { width: size, height: size, channels: 3, background: '#13171a' } })
    .composite([{ input: overlay }]).png().toFile(`public/icon-${size}.png`)
}
