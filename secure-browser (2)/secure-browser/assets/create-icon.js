const fs = require('fs')
const path = require('path')
const zlib = require('zlib')

const SIZE = 256

function crc32(buf) {
  let crc = 0xffffffff
  for (const byte of buf) {
    crc ^= byte
    for (let i = 0; i < 8; i += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii')
  const len = Buffer.alloc(4)
  const crc = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([len, typeBuf, data, crc])
}

function makePng() {
  const raw = Buffer.alloc((SIZE * 4 + 1) * SIZE)
  const cx = SIZE / 2
  const cy = SIZE / 2

  for (let y = 0; y < SIZE; y += 1) {
    const row = y * (SIZE * 4 + 1)
    raw[row] = 0

    for (let x = 0; x < SIZE; x += 1) {
      const i = row + 1 + x * 4
      const dx = x - cx
      const dy = y - cy
      const dist = Math.sqrt(dx * dx + dy * dy)
      const inCircle = dist < 114
      const inShield =
        y >= 45 &&
        y <= 202 &&
        x >= 58 + Math.max(0, y - 134) * 0.46 &&
        x <= 198 - Math.max(0, y - 134) * 0.46
      const border =
        Math.abs(dist - 116) < 5 ||
        (inShield && (Math.abs(x - 58 - Math.max(0, y - 134) * 0.46) < 4 ||
          Math.abs(x - 198 + Math.max(0, y - 134) * 0.46) < 4 ||
          Math.abs(y - 45) < 4))

      let r = 15
      let g = 23
      let b = 42
      let a = 0

      if (inCircle) {
        r = 79
        g = 70
        b = 229
        a = 255
      }
      if (inShield) {
        r = 30
        g = 41
        b = 59
        a = 255
      }
      if (border) {
        r = 165
        g = 243
        b = 252
        a = 255
      }
      if (x > 112 && x < 144 && y > 88 && y < 158) {
        r = 165
        g = 243
        b = 252
        a = 255
      }
      if (x > 98 && x < 158 && y > 144 && y < 170) {
        r = 165
        g = 243
        b = 252
        a = 255
      }

      raw[i] = r
      raw[i + 1] = g
      raw[i + 2] = b
      raw[i + 3] = a
    }
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(SIZE, 0)
  ihdr.writeUInt32BE(SIZE, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function makeIco(png) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(1, 4)

  const entry = Buffer.alloc(16)
  entry[0] = 0
  entry[1] = 0
  entry[2] = 0
  entry[3] = 0
  entry.writeUInt16LE(1, 4)
  entry.writeUInt16LE(32, 6)
  entry.writeUInt32LE(png.length, 8)
  entry.writeUInt32LE(22, 12)

  return Buffer.concat([header, entry, png])
}

const png = makePng()
const ico = makeIco(png)
const outPath = path.join(__dirname, 'icon.ico')
fs.writeFileSync(outPath, ico)
console.log(`Wrote 256x256 icon to ${outPath}`)
