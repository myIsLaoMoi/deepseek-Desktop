// 从 assets 里的 SVG 生成 Capacitor Assets 需要的 PNG 源图
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = path.dirname(fileURLToPath(import.meta.url))
const assets = path.join(root, '..', 'assets')
const read = (name) => readFileSync(path.join(assets, name))

const background = read('icon-background.svg')
const foreground = read('icon-foreground.svg')

const iconSize = 1024
const splashSize = 2732

const write = async (name, image) => {
  await image.png().toFile(path.join(assets, name))
  console.log('wrote', name)
}

await write('icon-background.png', sharp(background).resize(iconSize, iconSize))
await write('icon-foreground.png', sharp(foreground).resize(iconSize, iconSize))
await write(
  'icon-only.png',
  sharp(background).resize(iconSize, iconSize).composite([{ input: await sharp(foreground).resize(iconSize, iconSize).png().toBuffer() }])
)

// 启动页：居中标识，四周留白，深浅两套底色
const splashGlyph = async () =>
  sharp(read('splash-glyph.svg')).resize(Math.round(splashSize * 0.34)).png().toBuffer()

const splash = async (name, color) => {
  const glyph = await splashGlyph()
  const meta = await sharp(glyph).metadata()
  await write(
    name,
    sharp({ create: { width: splashSize, height: splashSize, channels: 4, background: color } }).composite([
      {
        input: glyph,
        top: Math.round((splashSize - (meta.height ?? 0)) / 2),
        left: Math.round((splashSize - (meta.width ?? 0)) / 2),
      },
    ])
  )
}

await splash('splash.png', '#F7F9FC')
await splash('splash-dark.png', '#16181C')
