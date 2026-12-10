import { crc32, deflateSync } from 'node:zlib'
import sharp from 'sharp'

function chunk(kind, data) {
  const code = Buffer.from(kind)
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length)
  code.copy(out, 4)
  data.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, out.length - 4)), out.length - 4)
  return out
}

// Two distinct PNGs fit independently and exceed the model's combined
// Base64 budget. Fixed pseudorandom pixels keep the fixture reproducible.
export function fixturePng(seed) {
  const width = 900, height = 750
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 2
  const stride = 1 + width * 3
  const scanlines = Buffer.alloc(stride * height)
  for (let y = 0; y < height; y++) {
    for (let x = 1; x < stride; x++) {
      seed ^= seed << 13
      seed ^= seed >>> 17
      seed ^= seed << 5
      scanlines[y * stride + x] = seed & 255
    }
  }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(scanlines, { level: 1 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

export function fixturePngWithMetadata() {
  return sharp({ create: { width: 96, height: 96, channels: 3, background: '#406080' } }).withMetadata().png().toBuffer()
}

export const fixtureGif = Buffer.from('47494638396101000100800000000000ffffff21f90400140000002c000000000100010000020244010021f904001e0000002c00000000010001000002024c01003b', 'hex')
