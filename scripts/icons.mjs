import sharp from 'sharp'
import { readFileSync } from 'node:fs'
const dial = readFileSync('public/dial.svg', 'utf8')
for (const [path, size, inset] of [
  ['public/icon-512.png', 512, 104],
  ['public/icon-192.png', 192, 104],
  ['public/maskable.png', 512, 140],
  ['app/apple-icon.png', 180, 104],
  ['app/icon.png', 64, 65],
]) {
  const icon = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">
 <defs><linearGradient id="ground" x1=".2" y1="0" x2=".8" y2="1"><stop stop-color="#ffffff"/><stop offset="1" stop-color="#eaf3ff"/></linearGradient></defs>
 <rect width="1024" height="1024" fill="url(#ground)"/>
 ${dial.replace('<svg ', `<svg x="${inset}" y="${inset}" width="${1024 - 2 * inset}" height="${1024 - 2 * inset}" `)}
 </svg>`
  await sharp(Buffer.from(icon)).removeAlpha().png().toFile(path)
}
