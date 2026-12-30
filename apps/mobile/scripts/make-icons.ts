/**
 * Genera la imagen del splash nativo y el ícono de notificación. El ícono de la app (icon.png y adaptive-*.png)
 * es un diseño aparte: sus originales están en docs/icono y se copian tal cual a assets. Uso: npx tsx apps/mobile/scripts/make-icons.ts
 */
import { FIGURES, FIGURE_VIEWBOX, figurePoints } from '../../../packages/shared/src/figures';
import { figurePaths, NATIVE_SPLASH, SPLASH_COLORS, STAGE, TRACK } from '../src/lib/splashFigure';
import { BRAND } from '../src/lib/splashGlyphs';
import sharp from 'sharp';
import path from 'node:path';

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

/** Primer cuadro de la animación de carga (AnimatedSplash): marca en contorno y figura de pie con la barra. */
function splash(size: number): string {
  const { ink, white } = SPLASH_COLORS;
  const f = figurePaths(0, 0, 0);
  const side = NATIVE_SPLASH.size / NATIVE_SPLASH.scale; // lado del cuadro, en unidades del lienzo
  const viewBox = [(STAGE.width - side) / 2, (STAGE.height - side) / 2, side, side].join(' ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${viewBox}">
<path d="${BRAND.mi + BRAND.pauta}" fill="none" stroke="${ink}" stroke-width="2.2" stroke-opacity=".5"/>
<rect x="${TRACK.x}" y="${TRACK.y}" width="${TRACK.width}" height="${TRACK.height}" rx="3" fill="${ink}" fill-opacity=".18"/>
<path d="${f.shadow}" fill="${ink}" fill-opacity=".16"/>
<path d="${f.limbs}" fill="${ink}"/><path d="${f.torso}" fill="${ink}"/>
<path d="${f.joints}" fill="${white}" stroke="${ink}" stroke-width="3"/>
<path d="${f.rod}" fill="none" stroke="${ink}" stroke-width="8" stroke-linecap="round"/>
<path d="${f.plates}" fill="${ink}"/><path d="${f.shine}" fill="${white}" fill-opacity=".35"/></svg>`;
}

async function write(name: string, content: string) {
  await sharp(Buffer.from(content)).png().toFile(path.join(OUT, name));
  console.log('ok', name);
}

async function main() {
  await write('splash-icon.png', splash(768)); // 192 dp a 4x
  // Notificación: Android la pinta monocroma; solo importa la forma (blanca sobre transparente).
  await write('notification-icon.png', svg(96, 0.86, { color: '#FFFFFF', floor: false }));
}

void main();
