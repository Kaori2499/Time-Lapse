import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { crc32 as crc32Bytes, deflateSync } from "node:zlib";

const { join } = path;

const projectRoot = join(import.meta.dirname, "..");
const root = join(projectRoot, "public", "icons");
const sourceSvg = "C:\\Users\\Administrator\\Downloads\\circle-dot.svg";
mkdirSync(root, { recursive: true });
copyFileSync(sourceSvg, join(root, "circle-dot.svg"));

const chunk = function chunk(type, data) {
  const typeBuf = Buffer.from(type);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32Bytes(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crcBuf]);
};

const png = function png(size, paint) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x += 1) {
      const [r, g, b, a] = paint(x, y, size);
      const i = row + 1 + x * 4;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
      raw[i + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
};

const cover = function cover(distance, radius, softness) {
  return Math.max(0, Math.min(1, (radius - distance) / softness + 0.5));
};

const circleDot = function circleDot(stroke, background) {
  return (x, y, size) => {
    const scale = size / 24;
    const cx = size / 2;
    const cy = size / 2;
    const px = x + 0.5;
    const py = y + 0.5;
    const dist = Math.hypot(px - cx, py - cy);
    const softness = Math.max(0.75, scale);

    const outer = Math.min(
      cover(dist, (10 + 1) * scale, softness),
      1 - cover(dist, (10 - 1) * scale, softness)
    );
    const inner = cover(dist, 2 * scale, softness);
    const alpha = Math.max(outer, inner);

    if (background) {
      const bgAlpha = 1;
      const outA = alpha + bgAlpha * (1 - alpha);
      return [
        Math.round((stroke[0] * alpha + background[0] * (1 - alpha)) / outA),
        Math.round((stroke[1] * alpha + background[1] * (1 - alpha)) / outA),
        Math.round((stroke[2] * alpha + background[2] * (1 - alpha)) / outA),
        255,
      ];
    }

    return [...stroke, Math.round(alpha * 255)];
  };
};

const files = {
  "dark@1x.png": png(23, circleDot([245, 245, 245])),
  "dark@2x.png": png(46, circleDot([245, 245, 245])),
  "light@1x.png": png(23, circleDot([40, 40, 40])),
  "light@2x.png": png(46, circleDot([40, 40, 40])),
  "plugin-dark@1x.png": png(24, circleDot([245, 245, 245], [38, 38, 38])),
  "plugin-dark@2x.png": png(48, circleDot([245, 245, 245], [38, 38, 38])),
  "plugin-light@1x.png": png(24, circleDot([40, 40, 40], [235, 235, 235])),
  "plugin-light@2x.png": png(48, circleDot([40, 40, 40], [235, 235, 235])),
};

for (const [name, data] of Object.entries(files)) {
  writeFileSync(join(root, name), data);
}

console.log("Wrote circle-dot icons to", root);
