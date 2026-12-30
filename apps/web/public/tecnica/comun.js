// Lo que comparten el modo cámara (app.js) y los modos sin cámara (guia.js): parámetros, preferencias, reglas, voz y figura.
import { EXERCISES, BONES, JOINTS, applyRules, decodeRules, guideFigure } from './coach.js';

export const $ = (id) => document.getElementById(id);
export const RN = window.ReactNativeWebView; // presente cuando corre dentro de la app MiPauta
export const params = new URLSearchParams(location.search);

// ---------- Dosis programada y márgenes que manda la app ----------
export const intParam = (k, max) => { const n = parseInt(params.get(k) ?? '', 10); return n > 0 && n <= max ? n : 0; };
export const target = intParam('reps', 100); // 0 = sin meta
export const totalSeries = intParam('series', 50);
export const serieText = (n) => (totalSeries && n <= totalSeries ? `Serie ${n} de ${totalSeries}` : `Serie ${n}`);
// La app dibuja "Volver" sobre la página: los controles empiezan debajo.
if (params.has('top')) document.documentElement.style.setProperty('--top', `${intParam('top', 200) + 60}px`);
if (params.has('bottom')) document.documentElement.style.setProperty('--bottom', `${intParam('bottom', 200) + 16}px`);

// ---------- Preferencias y reglas ----------
const KEY = 'mipauta-coach-reglas-v1', PREF = 'mipauta-coach-pref-v2';
export const clone = (o) => JSON.parse(JSON.stringify(o));
const load = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
export const pref = { ejercicio: 'sentadilla', lado: 'auto', voz: 'todo', cam: 'environment', metro: false, figura: true, fantasma: true, modelo: 'lite', ...(load(PREF) || {}) };
export const savePref = () => store(PREF, pref);
if (Object.hasOwn(EXERCISES, params.get('ejercicio') ?? '')) pref.ejercicio = params.get('ejercicio');

// Si el tratante mandó reglas, mandan esas: no se leen las guardadas en el celular ni se pueden editar.
export const fixedRules = params.has('reglas');
export const rules = clone(EXERCISES);
if (fixedRules) {
  try { rules[pref.ejercicio] = applyRules(rules[pref.ejercicio], decodeRules(params.get('reglas'))); }
  catch (e) { console.warn('Reglas del tratante no válidas; se usan los valores de partida.', e); }
} else {
  const saved = load(KEY);
  if (saved) for (const k in saved) if (rules[k]) rules[k] = { ...rules[k], ...saved[k] };
}
export const saveRules = () => store(KEY, rules);
export const ex = () => rules[pref.ejercicio];

// ---------- Voz: sin repetir lo mismo ----------
const lastSaid = new Map();
export function say(text, { always = false, gap = 10000 } = {}) {
  if (pref.voz === 'no') return;
  const now = performance.now();
  if (!always && now - (lastSaid.get(text) ?? -1e9) < gap) return;
  lastSaid.set(text, now);
  if (RN) { RN.postMessage(JSON.stringify({ tipo: 'voz', texto: text })); return; }
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'es-CL'; u.rate = 1.1;
  const v = speechSynthesis.getVoices().find((x) => /^es[-_](CL|419|US|MX)/i.test(x.lang)) || speechSynthesis.getVoices().find((x) => /^es/i.test(x.lang));
  if (v) u.voice = v;
  speechSynthesis.speak(u);
}
window.speechSynthesis?.getVoices?.();

// ---------- Figura ----------
export function bones(c, P, list) {
  c.beginPath(); // un solo trazo: así la transparencia no se suma en las uniones
  for (const [a, b] of list) if (P[a] && P[b]) { c.moveTo(P[a].x, P[a].y); c.lineTo(P[b].x, P[b].y); }
  c.stroke();
}

// Dibuja la figura guía llenando el canvas (W × H en px de pantalla). dir: 1 mira a la derecha, -1 a la izquierda.
export function drawFigure(canvas, W, H, e, g, { ambos = false, dir = 1 } = {}) {
  const c = canvas.getContext('2d'), d = devicePixelRatio || 1;
  if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) { canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); }
  const k = Math.min((H - 14) / 300, W / 245); // cuerpo tipo: 300 de alto y 245 de ancho con los brazos arriba
  const P = guideFigure(e, g, ambos);
  // centra el recorrido
  const cx = e.principal === 'rodilla' ? (e.meta > e.reposo ? 40 : -12) : e.principal === 'codo' ? -14 : ambos ? 0 : -30;
  c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(8, H - 6, W - 16, 3);
  c.setTransform(d * k * dir, 0, 0, d * k, d * (W / 2 + dir * cx * k), d * (H - 9));
  c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = '#fff'; c.fillStyle = '#fff'; c.lineWidth = 15;
  bones(c, P, BONES);
  if (P.otro) {
    bones(c, P.otro, BONES);
    bones(c, { a: P.hombro, b: P.otro.hombro, c: P.cadera, d: P.otro.cadera }, [['a', 'b'], ['c', 'd']]);
  } else { c.lineWidth = 11; c.beginPath(); c.moveTo(0, 0); c.lineTo(26, 0); c.stroke(); }
  c.beginPath(); c.arc(P.cabeza.x, P.cabeza.y, 21, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#FF5B1F';
  for (const n of JOINTS) { c.beginPath(); c.arc(P[n].x, P[n].y, 5.5, 0, Math.PI * 2); c.fill(); }
}
