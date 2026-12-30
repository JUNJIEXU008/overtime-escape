import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const SRC_DIR = 'C:/Users/94650/AppData/Local/Temp/overtime-escape-assets';
const OUT_DIR = path.resolve('public/assets/sprites');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SHEETS = [
  {
    file: 'sheet_chars.png',
    cols: 2,
    rows: 2,
    maxSide: 384,
    names: [
      ['boss.png', 'printer.png'],
      ['worker.png', 'vortex.png'],
    ],
  },
  {
    file: 'sheet_items.png',
    cols: 3,
    rows: 2,
    maxSide: 192,
    names: [
      ['tile_coffee.png', 'tile_fish.png', 'tile_leave.png'],
      ['obs_urgent.png', 'obs_ppt.png', 'obs_99plus.png'],
    ],
  },
  {
    file: 'sheet_boss.png',
    cols: 2,
    rows: 1,
    maxSides: [[384, 224]],
    names: [['boss_client.png', 'obs_mega_crate.png']],
  },
];

function whiteDist(r, g, b) {
  const dr = 255 - r;
  const dg = 255 - g;
  const db = 255 - b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function removeBorderWhite(data, w, h) {
  const bg = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  // Tolerance ~32 per channel => Euclidean ~55
  const HARD_TOL = 52;

  const tryPush = (x, y) => {
    const idx = y * w + x;
    if (bg[idx]) return;
    const p = idx * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const a = data[p + 3];
    if (a < 16 || whiteDist(r, g, b) <= HARD_TOL) {
      bg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    tryPush(x, 0);
    tryPush(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tryPush(0, y);
    tryPush(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) tryPush(x - 1, y);
    if (x < w - 1) tryPush(x + 1, y);
    if (y > 0) tryPush(x, y - 1);
    if (y < h - 1) tryPush(x, y + 1);
  }

  // Zero out exterior background
  for (let i = 0; i < w * h; i++) {
    if (bg[i]) {
      data[i * 4 + 3] = 0;
    }
  }

  // Smooth anti-aliased edge feathering + white halo defringe on boundary pixels
  const edge = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (bg[idx]) continue;
      if (
        bg[idx - 1] || bg[idx + 1] || bg[idx - w] || bg[idx + w] ||
        bg[idx - w - 1] || bg[idx - w + 1] || bg[idx + w - 1] || bg[idx + w + 1]
      ) {
        edge[idx] = 1;
      }
    }
  }

  for (let i = 0; i < w * h; i++) {
    if (!edge[i]) continue;
    const p = i * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const d = whiteDist(r, g, b);
    const sat = Math.max(r, g, b) - Math.min(r, g, b);
    if (d < 120 && sat < 55) {
      const t = Math.max(0, Math.min(1, (d - HARD_TOL * 0.7) / (120 - HARD_TOL * 0.7)));
      const newA = Math.round(t * 255);
      data[p + 3] = newA;
      if (newA > 12 && t < 0.98) {
        // Un-blend white background from edge pixel
        const inv = 1 / t;
        data[p] = Math.max(0, Math.min(255, Math.round((r - 255 * (1 - t)) * inv)));
        data[p + 1] = Math.max(0, Math.min(255, Math.round((g - 255 * (1 - t)) * inv)));
        data[p + 2] = Math.max(0, Math.min(255, Math.round((b - 255 * (1 - t)) * inv)));
      }
    }
  }
}

async function processSheet(sheet) {
  const srcPath = path.join(SRC_DIR, sheet.file);
  const meta = await sharp(srcPath).metadata();
  const cellW = Math.floor(meta.width / sheet.cols);
  const cellH = Math.floor(meta.height / sheet.rows);
  console.log(`\n[Sheet] ${sheet.file}: ${meta.width}x${meta.height} -> cell ${cellW}x${cellH}`);

  for (let r = 0; r < sheet.rows; r++) {
    for (let c = 0; c < sheet.cols; c++) {
      const outName = sheet.names[r][c];
      const left = c * cellW;
      const top = r * cellH;
      const { data, info } = await sharp(srcPath)
        .extract({ left, top, width: cellW, height: cellH })
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

      removeBorderWhite(data, info.width, info.height);

      // Compute tight bounding box
      let minX = info.width, minY = info.height, maxX = -1, maxY = -1;
      let opaqueCount = 0;
      for (let y = 0; y < info.height; y++) {
        for (let x = 0; x < info.width; x++) {
          const a = data[(y * info.width + x) * 4 + 3];
          if (a > 20) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
            opaqueCount++;
          }
        }
      }

      if (maxX < minX || maxY < minY) {
        throw new Error(`Sprite ${outName} ended up completely blank!`);
      }

      const cropW = maxX - minX + 1;
      const cropH = maxY - minY + 1;
      const PAD = 4;

      const outPath = path.join(OUT_DIR, outName);
      const cellMaxSide = sheet.maxSides ? sheet.maxSides[r][c] : sheet.maxSide;
      const processed = await sharp(data, {
        raw: { width: info.width, height: info.height, channels: 4 },
      })
        .extract({ left: minX, top: minY, width: cropW, height: cropH })
        .extend({
          top: PAD,
          bottom: PAD,
          left: PAD,
          right: PAD,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .resize({
          width: cellMaxSide,
          height: cellMaxSide,
          fit: 'inside',
          withoutEnlargement: true,
          kernel: sharp.kernel.lanczos3,
        })
        .png({ compressionLevel: 9 })
        .toFile(outPath);

      const ratio = ((opaqueCount / (cropW * cropH)) * 100).toFixed(1);
      const cornerAlpha = data[3];
      console.log(
        `  OK ${outName.padEnd(16)} bbox=${cropW}x${cropH} -> ${processed.width}x${processed.height} opaque=${ratio}% cornerA=${cornerAlpha} size=${(processed.size / 1024).toFixed(1)}KB`
      );
    }
  }
}

async function main() {
  for (const sheet of SHEETS) {
    await processSheet(sheet);
  }

  // Copy & optimize bg_office.png (keep crisp aspect for 390px @ 2-3x DPR -> 1080px max width)
  const bgSrc = path.join(SRC_DIR, 'bg_office.png');
  const bgOut = path.join(OUT_DIR, 'bg_office.png');
  const bgInfo = await sharp(bgSrc)
    .resize({ width: 1080, withoutEnlargement: true, kernel: sharp.kernel.lanczos3 })
    .png({ compressionLevel: 8 })
    .toFile(bgOut);
  console.log(`\n[Backdrop] bg_office.png -> ${bgInfo.width}x${bgInfo.height} size=${(bgInfo.size / 1024).toFixed(1)}KB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
