import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../public");

function crc32(buffer) {
  let crc = ~0;
  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i];
    for (let bit = 0; bit < 8; bit += 1) {
      const mask = -(crc & 1);
      crc = (crc >>> 1) ^ (0xedb88320 & mask);
    }
  }
  return (~crc) >>> 0;
}

function chunk(type, data) {
  const name = Buffer.from(type);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([name, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function png(width, height, paint) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = paint(x, y, width);
      const i = row + 1 + x * 4;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
      raw[i + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function inRoundRect(x, y, left, top, right, bottom, radius) {
  if (x < left || x >= right || y < top || y >= bottom) {
    return false;
  }
  const cx = x < left + radius ? left + radius : x >= right - radius ? right - radius - 1 : x;
  const cy = y < top + radius ? top + radius : y >= bottom - radius ? bottom - radius - 1 : y;
  if (cx === x || cy === y) {
    return true;
  }
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}

function paint(x, y, size) {
  const bg = [247, 238, 233, 255];
  const peach = [201, 134, 116, 255];
  const cream = [255, 253, 251, 255];
  const line = [239, 227, 220, 255];
  const pad = Math.round(size * 0.1);
  const radius = Math.round(size * 0.18);
  const inner = Math.round(size * 0.18);
  const innerRadius = Math.round(size * 0.1);
  if (!inRoundRect(x, y, pad, pad, size - pad, size - pad, radius)) {
    return bg;
  }
  if (!inRoundRect(x, y, inner, inner, size - inner, size - inner, innerRadius)) {
    return peach;
  }
  const grid = Math.round(size * 0.08);
  const mid = Math.round(size / 2);
  if (Math.abs(x - mid) < Math.max(1, Math.round(size / 80)) || Math.abs(y - mid) < Math.max(1, Math.round(size / 80))) {
    return line;
  }
  const ring = Math.round(size * 0.26);
  if (y < inner + ring) {
    return [244, 216, 200, 255];
  }
  if ((x - inner) % grid === 0 || (y - inner - ring) % grid === 0) {
    return line;
  }
  return cream;
}

fs.mkdirSync(outDir, { recursive: true });
for (const size of [180, 192, 512]) {
  const name = size === 180 ? "apple-touch-icon.png" : `pwa-${size}.png`;
  fs.writeFileSync(path.join(outDir, name), png(size, size, (x, y) => paint(x, y, size)));
}
console.log("wrote icons");
