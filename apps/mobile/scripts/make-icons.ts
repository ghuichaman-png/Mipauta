/**
 * Genera ícono, ícono adaptable, splash e ícono de notificación desde la silueta de MiPauta
 * (sistema "Entrenamiento": tinta sobre señal). Uso: npx tsx apps/mobile/scripts/make-icons.ts
 */
import { FIGURES, FIGURE_VIEWBOX, figurePoints } from '../../../packages/shared/src/figures';
import sharp from 'sharp';
import path from 'node:path';

const SIGNAL = '#FF5B1F';
const INK = '#131B34';
const OUT = path.resolve(__dirname, '../assets');

/** Silueta de equilibrio (Tobillo) como grupo SVG en coordenadas del lienzo 120×90. */
function figure(color: string, floor: boolean): string {
  const pose = FIGURES.Tobillo;
  const { floorY, headRadius } = FIGURE_VIEWBOX;
  const limbs = pose.limbs
    .map((l) => `<polyline points="${figurePoints(l)}" fill="none" stroke="${color}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`)
    .join('');
  return [
    floor ? `<rect x="34" y="${floorY}" width="52" height="3.5" rx="1.7" fill="${color}" opacity="0.28"/>` : '',
    limbs,
    `<polyline points="${figurePoints(pose.torso)}" fill="none" stroke="${color}" stroke-width="11.5" stroke-linecap="round"/>`,
    `<circle cx="${pose.head[0]}" cy="${pose.head[1]}" r="${headRadius}" fill="${color}"/>`,
  ].join('');
}

/** Lienzo cuadrado `size` con la silueta centrada ocupando `scale` del alto. */
function svg(size: number, scale: number, opts: { bg?: string; color: string; floor: boolean }): string {
  // Caja de la silueta (con suelo): x 34–86, y 0–90 → centro (60, 45), alto 90.
  const s = (size * scale) / 92;
  const tx = size / 2 - 60 * s;
  const ty = size / 2 - 45 * s;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
${opts.bg ? `<rect width="${size}" height="${size}" fill="${opts.bg}"/>` : ''}
<g transform="translate(${tx} ${ty}) scale(${s})">${figure(opts.color, opts.floor)}</g></svg>`;
}

async function write(name: string, content: string) {
  await sharp(Buffer.from(content)).png().toFile(path.join(OUT, name));
  console.log('ok', name);
}

async function main() {
  await write('icon.png', svg(1024, 0.66, { bg: SIGNAL, color: INK, floor: true }));
  // Android recorta el ícono adaptable a ~66 % central: la silueta va más chica y el fondo lo pone app.json.
  await write('adaptive-icon.png', svg(1024, 0.46, { color: INK, floor: true }));
  await write('splash-icon.png', svg(512, 0.8, { color: INK, floor: true }));
  // Notificación: Android la pinta monocroma; solo importa la forma (blanca sobre transparente).
  await write('notification-icon.png', svg(96, 0.86, { color: '#FFFFFF', floor: false }));
}

void main();
