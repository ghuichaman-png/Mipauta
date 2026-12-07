// Genera los iconos de MiPauta (icono, adaptive, splash, notificación) desde un SVG inline.
// Uso: npm run icons   (desde apps/mobile)
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BLUE = '#0037B0';
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets');
mkdirSync(out, { recursive: true });

// Símbolo: trazo tipo "pulso" que termina en una marca de verificación. Ocupa x 160..770, y 350..690.
const PULSE = 'M160 540 H290 L350 430 L420 610 L470 690 L770 350';

/** SVG cuadrado de `size` px con el símbolo escalado (`scale` = fracción del lienzo que ocupa el ancho del símbolo). */
function svg({ size, bg, stroke, scale }) {
  const k = (size * scale) / 610;
  const sw = 64; // grosor en unidades del símbolo
  const bgRect = bg ? `<rect width="${size}" height="${size}" fill="${bg}"/>` : '';
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
      bgRect +
      `<g transform="translate(${size / 2} ${size / 2}) scale(${k}) translate(-465 -520)">` +
      `<path d="${PULSE}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>` +
      `</g></svg>`,
  );
}

const jobs = [
  // Icono: fondo sólido, sin transparencia.
  ['icon.png', { size: 1024, bg: BLUE, stroke: '#FFFFFF', scale: 0.62 }],
  // Adaptive: primer plano transparente, símbolo dentro de la zona segura (66%).
  ['adaptive-icon.png', { size: 1024, bg: null, stroke: '#FFFFFF', scale: 0.5 }],
  ['splash-icon.png', { size: 512, bg: null, stroke: BLUE, scale: 0.7 }],
  ['notification-icon.png', { size: 96, bg: null, stroke: '#FFFFFF', scale: 0.8 }],
];

for (const [name, opts] of jobs) {
  const img = sharp(svg(opts)).png();
  await (opts.bg ? img.flatten({ background: opts.bg }) : img).toFile(join(out, name));
  console.log('generado', name);
}
