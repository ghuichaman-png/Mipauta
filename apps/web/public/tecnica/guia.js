// Modos sin cámara. modo=demo: la figura repite el ejercicio ("Así se hace").
// modo=guia: el paciente hace la serie siguiendo la figura; nada se mide.
import { repLoop } from './coach.js';
import { $, RN, params, target, totalSeries, serieText, intParam, pref, savePref, ex, say, drawFigure } from './comun.js';

const demo = params.get('modo') === 'demo';
const e = ex(), fig = $('loopFig');
document.body.classList.add('loop', demo ? 'demo' : 'guia');
$('stage').hidden = true; $('loop').hidden = false;

function paint(now) {
  $('loopWord').textContent = now.palabra;
  $('loopSecs').textContent = now.detalle;
  drawFigure(fig, fig.clientWidth, fig.clientHeight, e, now.g, { ambos: true });
}

if (demo) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) { // quieta en la meta
    const still = () => paint(repLoop(e, 0.8 + e.tempo.ida - 1e-6));
    still(); addEventListener('resize', still);
  } else {
    const t0 = performance.now();
    const frame = (t) => { paint(repLoop(e, Math.max(0, t - t0) / 1000)); requestAnimationFrame(frame); };
    requestAnimationFrame(frame);
  }
} else guided();

function guided() {
  const READY = 3; // segundos para ponerse en posición
  let state = 'idle', t = 0, last = 0, fase = '', serie = intParam('serie', 99) || 1, wakeLock = null;
  const rest = { ...repLoop(e, 0), palabra: 'LISTO', detalle: '' };
  $('loopName').textContent = e.nombre;

  function render() {
    $('loopSerie').textContent = serieText(serie);
    const on = state === 'running' || state === 'paused';
    $('loopMain').textContent = state === 'running' ? 'Pausa' : state === 'paused' ? 'Seguir' : state === 'done' ? (totalSeries && serie > totalSeries ? 'Hacer otra serie' : `Empezar serie ${serie}`) : 'Iniciar';
    $('loopEnd').hidden = !on;
    const mute = pref.voz === 'no';
    $('loopVoice').setAttribute('aria-label', mute ? 'Activar la voz' : 'Silenciar la voz');
    $('loopWave').toggleAttribute('hidden', mute); $('loopMute').toggleAttribute('hidden', !mute);
  }
  const count = (n) => { $('loopCount').textContent = target ? `Repetición ${n} de ${target}` : `Repetición ${n}`; };

  function frame(now) {
    if (state !== 'running') return;
    t += Math.min(0.25, (now - last) / 1000); last = now; // si la pantalla se apaga, la serie espera
    if (t < 0) {
      paint({ ...rest, palabra: String(Math.ceil(-t)), detalle: 'Ponte en posición' });
    } else {
      const r = repLoop(e, t);
      if (target && r.rep > target) return finish(target);
      if (r.fase !== fase) {
        fase = r.fase;
        if (fase === 'ida' || fase === 'vuelta') say(r.palabra.toLowerCase(), { always: true });
      }
      count(r.rep); paint(r);
    }
    requestAnimationFrame(frame);
  }
  function run() { state = 'running'; last = performance.now(); render(); requestAnimationFrame(frame); }
  async function start() {
    t = -READY; fase = ''; count(1); run();
    say('Ponte en posición', { always: true });
    try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {}
  }
  function finish(reps) {
    state = 'idle';
    try { wakeLock?.release(); } catch {}
    paint(rest);
    if (reps > 0) {
      state = 'done';
      const fin = totalSeries && serie >= totalSeries;
      $('loopCount').textContent = `${serieText(serie)} lista: ${reps} ${reps === 1 ? 'repetición' : 'repeticiones'}`;
      $('loopSecs').textContent = fin ? 'Terminaste todas las series' : 'Descansa antes de la próxima';
      say(fin ? 'Listo, terminaste todas las series' : 'Listo, serie completa. Descansa', { always: true });
      RN?.postMessage(JSON.stringify({ tipo: 'serie', modo: 'guia', reps }));
      serie++;
    } else count(1);
    render();
  }
  $('loopMain').onclick = () => {
    if (state === 'running') { state = 'paused'; render(); } else if (state === 'paused') run(); else start();
  };
  $('loopEnd').onclick = () => finish(t < 0 ? 0 : repLoop(e, t).rep - 1); // solo cuentan las repeticiones terminadas
  $('loopVoice').onclick = () => { pref.voz = pref.voz === 'no' ? 'todo' : 'no'; savePref(); render(); };
  addEventListener('resize', () => { if (state !== 'running') paint(state === 'paused' && t >= 0 ? repLoop(e, t) : rest); });
  count(1); render(); paint(rest);
}
