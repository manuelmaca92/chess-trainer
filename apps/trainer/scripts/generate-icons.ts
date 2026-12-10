import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

/**
 * Genera los iconos de la PWA: un peón claro sobre fondo verde. Las formas se definen una vez y se
 * dibujan tanto en SVG (favicon) como en PNG (instalación en Android e iOS).
 */
type Rgb = readonly [number, number, number];

interface Shape {
  /** Coordenadas normalizadas entre 0 y 1. */
  contains(x: number, y: number): boolean;
  /** La misma forma en SVG, con un lienzo de 100 × 100. */
  toSvg(): string;
}

const BACKGROUND: Rgb = [0x2f, 0x6f, 0x4f];
const PIECE: Rgb = [0xf3, 0xef, 0xe6];
const SUPERSAMPLING = 4;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const circle = (cx: number, cy: number, r: number): Shape => ({
  contains: (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r ** 2,
  toSvg: () => `<circle cx="${cx * 100}" cy="${cy * 100}" r="${r * 100}"/>`,
});

const rectangle = (left: number, top: number, width: number, height: number): Shape => ({
  contains: (x, y) => x >= left && x <= left + width && y >= top && y <= top + height,
  toSvg: () => `<rect x="${left * 100}" y="${top * 100}" width="${width * 100}" height="${height * 100}"/>`,
});

/** Trapecio centrado en x = 0,5, más estrecho arriba que abajo. */
const trapezoid = (top: number, bottom: number, topHalf: number, bottomHalf: number): Shape => ({
  contains: (x, y) => {
    if (y < top || y > bottom) return false;
    const half = topHalf + ((y - top) / (bottom - top)) * (bottomHalf - topHalf);
    return Math.abs(x - 0.5) <= half;
  },
  toSvg: () => {
    const points = [[0.5 - topHalf, top], [0.5 + topHalf, top], [0.5 + bottomHalf, bottom], [0.5 - bottomHalf, bottom]];
    return `<polygon points="${points.map(([x = 0, y = 0]) => `${x * 100},${y * 100}`).join(' ')}"/>`;
  },
});

/** Todo cabe en el 60 % central, la zona segura de los iconos "maskable" de Android. */
const PAWN: readonly Shape[] = [
  circle(0.5, 0.34, 0.09),
  rectangle(0.39, 0.43, 0.22, 0.05),
  trapezoid(0.47, 0.66, 0.065, 0.15),
  rectangle(0.31, 0.65, 0.38, 0.07),
];

function coverage(x: number, y: number, size: number): number {
  let inside = 0;
  for (let sy = 0; sy < SUPERSAMPLING; sy += 1) {
    for (let sx = 0; sx < SUPERSAMPLING; sx += 1) {
      const u = (x + (sx + 0.5) / SUPERSAMPLING) / size;
      const v = (y + (sy + 0.5) / SUPERSAMPLING) / size;
      if (PAWN.some((shape) => shape.contains(u, v))) inside += 1;
    }
  }
  return inside / SUPERSAMPLING ** 2;
}

function renderPixels(size: number): Buffer {
  const rowLength = size * 3 + 1;
  const pixels = Buffer.alloc(rowLength * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const amount = coverage(x, y, size);
      [0, 1, 2].forEach((channel) => {
        const blended = (BACKGROUND[channel] ?? 0) * (1 - amount) + (PIECE[channel] ?? 0) * amount;
        pixels[y * rowLength + 1 + x * 3 + channel] = Math.round(blended);
      });
    }
  }
  return pixels;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

function crc32(data: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}

/** PNG RGB de 8 bits sin dependencias: cabecera, datos comprimidos con zlib y cierre. */
function encodePng(size: number): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(renderPixels(size))),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function encodeSvg(): string {
  const [red, green, blue] = BACKGROUND.map((channel) => channel.toString(16).padStart(2, '0'));
  const [pieceRed, pieceGreen, pieceBlue] = PIECE.map((channel) => channel.toString(16).padStart(2, '0'));
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">',
    `<rect width="100" height="100" rx="22" fill="#${red}${green}${blue}"/>`,
    `<g fill="#${pieceRed}${pieceGreen}${pieceBlue}">${PAWN.map((shape) => shape.toSvg()).join('')}</g>`,
    '</svg>',
    '',
  ].join('\n');
}

const iconsDirectory = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
await mkdir(iconsDirectory, { recursive: true });
await writeFile(join(iconsDirectory, 'icon.svg'), encodeSvg());
for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]] as const) {
  await writeFile(join(iconsDirectory, name), encodePng(size));
}
console.log(`Iconos generados en ${iconsDirectory}`);
