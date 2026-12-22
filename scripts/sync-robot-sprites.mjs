import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, inflateSync } from 'node:zlib';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const MANIFEST_PATH = resolve(ROOT, 'scripts/robot-sprite-provenance.json');
const CANONICAL_ROOTS = Object.freeze([
  'com.github.copilot/extensions/aro-agent-monitor/assets',
  '.github/extensions/aro-agent-monitor/assets',
]);
const REFERENCE_ROOT = resolve(ROOT, CANONICAL_ROOTS[0]);
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const name = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  const checksum = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, checksum]);
}

export function decodePngRgba(image) {
  if (!image.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error('Invalid PNG signature.');
  const compressed = [];
  let width;
  let height;
  let channels;
  let offset = 8;
  while (offset < image.length) {
    const length = image.readUInt32BE(offset);
    const type = image.toString('ascii', offset + 4, offset + 8);
    const data = image.subarray(offset + 8, offset + 8 + length);
    const expectedCrc = crc32(Buffer.concat([Buffer.from(type), data]));
    if (image.readUInt32BE(offset + 8 + length) !== expectedCrc) {
      throw new Error(`Invalid PNG CRC for ${type}.`);
    }
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (
        data[8] !== 8
        || ![2, 6].includes(data[9])
        || data[10] !== 0
        || data[11] !== 0
        || data[12] !== 0
      ) throw new Error('Sprite PNG must be non-interlaced 8-bit RGB or RGBA.');
      channels = data[9] === 6 ? 4 : 3;
    } else if (type === 'IDAT') {
      compressed.push(data);
    }
    offset += length + 12;
  }
  if (!width || !height || !channels || offset !== image.length) {
    throw new Error('Invalid PNG structure.');
  }
  const filtered = inflateSync(Buffer.concat(compressed));
  const sourceStride = width * channels;
  const sourcePixels = Buffer.alloc(sourceStride * height);
  let cursor = 0;
  for (let y = 0; y < height; y += 1) {
    const filter = filtered[cursor++];
    const rowStart = y * sourceStride;
    for (let x = 0; x < sourceStride; x += 1) {
      const raw = filtered[cursor++];
      const left = x >= channels ? sourcePixels[rowStart + x - channels] : 0;
      const up = y > 0 ? sourcePixels[rowStart + x - sourceStride] : 0;
      const upLeft = y > 0 && x >= channels
        ? sourcePixels[rowStart + x - sourceStride - channels]
        : 0;
      let predictor = 0;
      if (filter === 1) predictor = left;
      else if (filter === 2) predictor = up;
      else if (filter === 3) predictor = Math.floor((left + up) / 2);
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        predictor = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
      } else if (filter !== 0) {
        throw new Error(`Unsupported PNG filter ${filter}.`);
      }
      sourcePixels[rowStart + x] = (raw + predictor) & 255;
    }
  }
  if (cursor !== filtered.length) throw new Error('Invalid PNG scanline length.');
  if (channels === 4) return { width, height, pixels: sourcePixels, sourceMode: 'RGBA' };
  const pixels = Buffer.alloc(width * height * 4);
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    sourcePixels.copy(pixels, pixel * 4, pixel * 3, pixel * 3 + 3);
    pixels[pixel * 4 + 3] = 255;
  }
  return { width, height, pixels, sourceMode: 'RGB' };
}

export function encodePngRgba({ width, height, pixels }) {
  const stride = width * 4;
  if (pixels.length !== stride * height) throw new Error('RGBA buffer has the wrong size.');
  const scanlines = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    scanlines[y * (stride + 1)] = 0;
    pixels.copy(scanlines, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(scanlines, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function cell(decoded, row, column, width, height) {
  const output = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const source = ((row * height + y) * decoded.width + column * width) * 4;
    decoded.pixels.copy(output, y * width * 4, source, source + width * 4);
  }
  return output;
}

function isRgbBackground(red, green, blue) {
  return Math.max(red, green, blue) <= 24
    && Math.max(red, green, blue) - Math.min(red, green, blue) <= 6;
}

function removeRgbBorderBackground(pixels, width, height) {
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;
  const enqueue = (x, y) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const pixel = y * width + x;
    if (visited[pixel]) return;
    visited[pixel] = 1;
    const offset = pixel * 4;
    if (!isRgbBackground(pixels[offset], pixels[offset + 1], pixels[offset + 2])) return;
    queue[tail++] = pixel;
  };
  for (let x = 0; x < width; x += 1) {
    enqueue(x, 0);
    enqueue(x, height - 1);
  }
  for (let y = 1; y < height - 1; y += 1) {
    enqueue(0, y);
    enqueue(width - 1, y);
  }
  while (head < tail) {
    const pixel = queue[head++];
    const x = pixel % width;
    const y = Math.floor(pixel / width);
    pixels[pixel * 4 + 3] = 0;
    enqueue(x - 1, y);
    enqueue(x + 1, y);
    enqueue(x, y - 1);
    enqueue(x, y + 1);
  }
}

function prepareCell(pixels, width, height, sourceMode) {
  const prepared = Buffer.from(pixels);
  if (sourceMode === 'RGB') removeRgbBorderBackground(prepared, width, height);
  for (let offset = 3; offset < prepared.length; offset += 4) {
    if (prepared[offset] < 8) prepared[offset] = 0;
  }
  return prepared;
}

function validateExpected(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label} mismatch: expected ${expected}, received ${actual}.`);
  }
}

export function buildRobotSpriteOutputs(manifest) {
  const { cellWidth, cellHeight, roleRows } = manifest.geometry;
  if (cellWidth !== 768 || cellHeight !== 1024 || roleRows !== 3) {
    throw new Error('Production sprite geometry must use 768x1024 cells and 3 role rows.');
  }
  const decodedSources = new Map();
  for (const source of manifest.sources) {
    const bytes = readFileSync(resolve(REFERENCE_ROOT, source.file));
    validateExpected(sha256(bytes), source.sha256, `${source.file} source SHA-256`);
    const decoded = decodePngRgba(bytes);
    validateExpected(decoded.width, source.width, `${source.file} width`);
    validateExpected(decoded.height, source.height, `${source.file} height`);
    decodedSources.set(source.id, decoded);
  }

  const outputs = new Map();
  for (const output of manifest.outputs) {
    const source = manifest.sources.find(({ id }) => id === output.source);
    const decoded = decodedSources.get(output.source);
    if (!source || !decoded) throw new Error(`Unknown source ${output.source}.`);
    validateExpected(output.frames.length, output.columns, `${output.asset} frame count`);
    const width = output.columns * cellWidth;
    const height = roleRows * cellHeight;
    const pixels = Buffer.alloc(width * height * 4);
    for (const [outputColumn, frame] of output.frames.entries()) {
      validateExpected(frame.column >= 0 && frame.column < source.columns, true, `${output.asset} source column`);
      for (let row = 0; row < roleRows; row += 1) {
        const prepared = prepareCell(
          cell(decoded, row, frame.column, cellWidth, cellHeight),
          cellWidth,
          cellHeight,
          decoded.sourceMode,
        );
        for (let offset = 3; offset < prepared.length; offset += 4) {
          prepared[offset] = Math.round(
            prepared[offset] * (frame.alphaNumerator ?? 1) / (frame.alphaDenominator ?? 1),
          );
        }
        for (let y = 0; y < cellHeight; y += 1) {
          prepared.copy(
            pixels,
            ((row * cellHeight + y) * width + outputColumn * cellWidth) * 4,
            y * cellWidth * 4,
            (y + 1) * cellWidth * 4,
          );
        }
      }
    }
    const png = encodePngRgba({ width, height, pixels });
    if (output.rawRgbaSha256) {
      validateExpected(sha256(pixels), output.rawRgbaSha256, `${output.asset} raw RGBA SHA-256`);
      validateExpected(sha256(png), output.pngSha256, `${output.asset} PNG SHA-256`);
      validateExpected(png.length, output.byteLength, `${output.asset} byte length`);
    }
    outputs.set(output.asset, png);
  }
  return outputs;
}

function writeAtomically(path, bytes) {
  const temporaryPath = `${path}.sync-${process.pid}`;
  writeFileSync(temporaryPath, bytes);
  renameSync(temporaryPath, path);
}

export function syncRobotSprites({ check = false, refreshManifest = false } = {}) {
  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
  const outputs = buildRobotSpriteOutputs(manifest);
  if (refreshManifest) {
    for (const output of manifest.outputs) {
      const png = outputs.get(output.asset);
      const decoded = decodePngRgba(png);
      output.pngSha256 = sha256(png);
      output.rawRgbaSha256 = sha256(decoded.pixels);
      output.byteLength = png.length;
    }
    writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);
  }
  for (const root of CANONICAL_ROOTS) mkdirSync(resolve(ROOT, root), { recursive: true });
  const expectedAssets = new Set(outputs.keys());
  for (const root of CANONICAL_ROOTS) {
    const assetRoot = resolve(ROOT, root);
    for (const entry of readdirSync(assetRoot)) {
      if (entry.startsWith('robot-') && entry.endsWith('.png') && !expectedAssets.has(entry)) {
        if (check) throw new Error(`${resolve(assetRoot, entry)} is not a production sprite asset.`);
        rmSync(resolve(assetRoot, entry));
      }
    }
    for (const [asset, bytes] of outputs) {
      const path = resolve(ROOT, root, asset);
      if (check) {
        if (!existsSync(path) || !readFileSync(path).equals(bytes)) {
          throw new Error(`${path} is missing or out of sync.`);
        }
      }
    }
  }
  for (const root of CANONICAL_ROOTS) {
    for (const [asset, bytes] of outputs) {
      const path = resolve(ROOT, root, asset);
      if (!check) {
        writeAtomically(path, bytes);
      }
    }
  }
  return outputs;
}

if (
  process.argv[1]
  && resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const check = process.argv.includes('--check');
  const refreshManifest = process.argv.includes('--refresh-manifest');
  try {
    syncRobotSprites({ check, refreshManifest });
    console.log(check ? 'Robot sprite assets are in sync.' : 'Robot sprite assets synchronized.');
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
