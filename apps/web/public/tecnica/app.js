// MediaPipe Tasks Vision 1.3.0 desde CDN y modelos oficiales de Google (el panel no guarda archivos de 30 MB).
import { PoseLandmarker, FilesetResolver } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/vision_bundle.mjs';
const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm';
const MODEL = (w) => `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_${w}/float16/1/pose_landmarker_${w}.task`;
import { EXERCISES, MEASURES, MEASURE_LABEL, MEASURE_SEGMENTS, LM, RepTracker, Ema, pickSide, visibleEnough, phaseName } from './coach.js';

{
  const $ = (id) => document.getElementById(id);
  const video = $('video'), canvas = $('canvas'), ctx = canvas.getContext('2d');
  const RN = window.ReactNativeWebView; // presente cuando corre dentro de la app MiPauta

  // ---------- Reglas editables (guardadas en este dispositivo) ----------
  const KEY = 'mipauta-coach-reglas-v1';
  const clone = (o) => JSON.parse(JSON.stringify(o));
  let rules = clone(EXERCISES);
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) for (const k in s) if (rules[k]) rules[k] = { ...rules[k], ...s[k] }; } catch {}
  const saveRules = () => { try { localStorage.setItem(KEY, JSON.stringify(rules)); } catch {} };

  for (const [k, ex] of Object.entries(EXERCISES)) $('exercise').add(new Option(ex.nombre, k));
  const params = new URLSearchParams(location.search);
  if (params.get('ejercicio') && EXERCISES[params.get('ejercicio')]) $('exercise').value = params.get('ejercicio');
  const ex = () => rules[$('exercise').value];

  function renderRules() {
    const e = ex();
    const f = [
      ['reposo', `${MEASURE_LABEL[e.principal]}: ángulo de inicio (°)`],
      ['meta', `${MEASURE_LABEL[e.principal]}: ángulo a alcanzar (°)`],
    ].map(([k, l]) => `<label>${l}<input type="number" data-k="${k}" value="${e[k]}"></label>`);
    f.push(`<label>Tiempo mínimo ${e.ida === 'excentrica' ? 'excéntrica' : 'concéntrica'} (s)<input type="number" step="0.1" data-t="ida" value="${e.tempo.ida}"></label>`);
    f.push(`<label>Tiempo mínimo ${e.ida === 'excentrica' ? 'concéntrica' : 'excéntrica'} (s)<input type="number" step="0.1" data-t="vuelta" value="${e.tempo.vuelta}"></label>`);
    e.limites.forEach((l, i) => {
      const kind = l.max != null ? 'max' : l.min != null ? 'min' : 'maxCambio';
      const txt = kind === 'max' ? 'máximo (°)' : kind === 'min' ? 'mínimo (°)' : 'cambio máximo desde el inicio (°)';
      f.push(`<label>${MEASURE_LABEL[l.medida]}: ${txt}<input type="number" data-l="${i}" data-kind="${kind}" value="${l[kind]}"></label>`);
    });
    $('rules').innerHTML = f.join('');
    $('view').textContent = `Posición del celular: ${e.vista}.`;
  }
  $('rules').addEventListener('change', (ev) => {
    const el = ev.target, v = parseFloat(el.value), e = ex();
    if (!Number.isFinite(v)) return;
    if (el.dataset.k) e[el.dataset.k] = v;
    else if (el.dataset.t) e.tempo[el.dataset.t] = v;
    else if (el.dataset.l) e.limites[+el.dataset.l][el.dataset.kind] = v;
    saveRules();
  });
  $('reset').addEventListener('click', () => { rules[$('exercise').value] = clone(EXERCISES[$('exercise').value]); saveRules(); renderRules(); });
  $('exercise').addEventListener('change', renderRules);
  renderRules();

  // ---------- Voz y sonido ----------
  let voiceOn = true, lastSpoke = 0;
  const esVoice = () => speechSynthesis?.getVoices?.().find((v) => /^es[-_](CL|419|US|MX)/i.test(v.lang)) || speechSynthesis?.getVoices?.().find((v) => /^es/i.test(v.lang));
  function say(text, { force = false, gap = 2200 } = {}) {
    if (!voiceOn) return;
    const now = performance.now();
    if (!force && now - lastSpoke < gap) return;
    lastSpoke = now;
    if (RN) { RN.postMessage(JSON.stringify({ tipo: 'voz', texto: text })); return; }
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'es-CL'; const v = esVoice(); if (v) u.voice = v; u.rate = 1.1;
    speechSynthesis.speak(u);
  }
  $('mute').addEventListener('click', () => { voiceOn = !voiceOn; $('mute').textContent = `Voz: ${voiceOn ? 'sí' : 'no'}`; $('mute').setAttribute('aria-pressed', String(!voiceOn)); });
  let audio;
  function tick(freq = 880) {
    try {
      audio ??= new AudioContext();
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = freq; g.gain.value = 0.15; o.connect(g); g.connect(audio.destination);
      o.start(); o.stop(audio.currentTime + 0.06);
    } catch {}
  }
  let cueTimer;
  function cue(text, good = false) {
    const c = $('cue'); c.textContent = text; c.classList.toggle('good', good); c.classList.add('on');
    clearTimeout(cueTimer); cueTimer = setTimeout(() => c.classList.remove('on'), 1600);
  }

  // ---------- Modelo de pose ----------
  let landmarker = null, loadedModel = null;
  async function loadModel() {
    const which = $('model').value;
    if (landmarker && loadedModel === which) return;
    $('ovText').textContent = 'Cargando el modelo de pose…';
    const files = await FilesetResolver.forVisionTasks(WASM);
    const opts = (delegate) => ({
      baseOptions: { modelAssetPath: MODEL(which), delegate },
      runningMode: 'VIDEO', numPoses: 1,
      minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    try { landmarker = await PoseLandmarker.createFromOptions(files, opts('GPU')); }
    catch { landmarker = await PoseLandmarker.createFromOptions(files, opts('CPU')); }
    loadedModel = which;
  }

  // ---------- Cámara ----------
  let stream = null;
  async function openCamera() {
    stream?.getTracks().forEach((t) => t.stop());
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: $('cam').value, width: { ideal: 720 }, height: { ideal: 960 }, frameRate: { ideal: 30 } },
    });
    video.srcObject = stream;
    await video.play();
    canvas.width = video.videoWidth || 720; canvas.height = video.videoHeight || 960;
    $('stage').style.aspectRatio = `${canvas.width}/${canvas.height}`;
  }

  // ---------- Bucle en vivo ----------
  let running = false, tracker = null, sideNow = 'izq', wakeLock = null, sessionStart = 0;
  const smooth = {};
  let frames = 0, fpsT = performance.now(), lastVideoTime = -1, lastTick = 0, phaseStart = 0, lastPhase = 'reposo';

  async function start() {
    $('start').disabled = true;
    try {
      await openCamera();
      await loadModel();
    } catch (e) {
      $('ovText').textContent = e?.name === 'NotAllowedError' ? 'Sin permiso para usar la cámara. Actívalo en el navegador y vuelve a intentar.' : 'No pude abrir la cámara o cargar el modelo: ' + (e?.message || e);
      $('start').disabled = false; return;
    }
    try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {}
    const e = ex();
    tracker = new RepTracker(e);
    for (const k in smooth) delete smooth[k];
    $('count').textContent = '0'; $('report').hidden = true;
    $('stage').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('start').hidden = true; $('stop').hidden = false; $('start').disabled = false;
    // cuenta regresiva para ponerse en posición
    say(`${e.nombre}. Ponte en posición`, { force: true });
    let previewing = true;
    const preview = () => { if (!previewing) return; drawFrame(null); requestAnimationFrame(preview); };
    preview();
    for (let i = 5; i > 0; i--) { $('ovText').innerHTML = `<div class="big">${i}</div>Ponte en posición: ${e.vista.toLowerCase()}`; await new Promise((r) => setTimeout(r, 1000)); }
    previewing = false;
    $('overlay').hidden = true;
    say('Comienza', { force: true });
    running = true; sessionStart = performance.now();
    requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    stream?.getTracks().forEach((t) => t.stop()); stream = null;
    try { wakeLock?.release(); } catch {}
    $('stop').hidden = true; $('start').hidden = false;
    $('overlay').hidden = false; $('ovText').textContent = 'Serie terminada.';
    showReport();
  }

  function toPx(lms) { return lms.map((l) => ({ x: l.x * canvas.width, y: l.y * canvas.height, visibility: l.visibility ?? 1 })); }

  function loop() {
    if (!running) return;
    if (video.currentTime !== lastVideoTime && video.readyState >= 2) {
      lastVideoTime = video.currentTime;
      const now = performance.now();
      const res = landmarker.detectForVideo(video, now);
      const lms = res.landmarks?.[0];
      frames++;
      if (now - fpsT > 1000) { $('fps').textContent = `${Math.round(frames * 1000 / (now - fpsT))} cps`; frames = 0; fpsT = now; }
      if (lms) process(lms, now / 1000); else { drawFrame(null); hint('No te veo. Aléjate un poco del celular'); }
    }
    requestAnimationFrame(loop);
  }

  function hint(t) { cue(t); say(t, { gap: 4000 }); }

  function process(lms, t) {
    const e = ex();
    const pts = toPx(lms);
    sideNow = $('side').value === 'auto' ? pickSide(lms, e) : $('side').value;
    if (!visibleEnough(lms, e, sideNow)) { drawFrame(pts, {}); hint('No veo bien la articulación. Ajusta el celular'); return; }
    const m = {};
    for (const k of new Set([e.principal, ...e.limites.map((l) => l.medida)])) {
      smooth[k] ??= new Ema(0.5);
      m[k] = smooth[k].push(MEASURES[k](pts, sideNow));
    }
    const evs = tracker.feed(t, m);
    const live = tracker.liveFaults(m);
    for (const ev of evs) {
      if (ev.tipo === 'limite') { cue(ev.limite.aviso); say(ev.limite.aviso, { gap: 1500 }); }
      if (ev.tipo === 'giro' && !ev.alcanzado) { cue(e.msgRango); }
      if (ev.tipo === 'rep') onRep(ev.rep);
    }
    // fase y guía de tempo
    if (tracker.phase !== lastPhase) { phaseStart = t; lastPhase = tracker.phase; }
    $('phase').textContent = phaseName(e, tracker.phase);
    const p = Math.max(0, Math.min(1, tracker.progress(m[e.principal])));
    let g = 0;
    if (tracker.phase === 'ida') g = Math.min(1, (t - phaseStart) / e.tempo.ida);
    else if (tracker.phase === 'vuelta') g = Math.max(0, 1 - (t - phaseStart) / e.tempo.vuelta);
    $('you').style.left = `${p * 100}%`; $('ghost').style.left = `${g * 100}%`;
    $('tempoLabel').textContent = `Guía de tempo: ${e.ida === 'excentrica' ? 'bajar' : 'subir'} ${e.tempo.ida} s · ${e.ida === 'excentrica' ? 'subir' : 'bajar'} ${e.tempo.vuelta} s`;
    if ($('metro').checked && tracker.phase !== 'reposo' && t - lastTick >= 1) { lastTick = t; tick(tracker.phase === 'ida' ? 880 : 660); }
    $('angle').textContent = `${MEASURE_LABEL[e.principal]} ${Math.round(m[e.principal])}°`;
    drawFrame(pts, live, m);
  }

  const NUM = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince'];
  function onRep(rep) {
    $('count').textContent = String(rep.n);
    const first = rep.fallas[0];
    const n = NUM[rep.n] ?? String(rep.n);
    if (first) { say(`${n}. ${first.aviso}`, { force: true }); cue(first.aviso); }
    else { say(n, { force: true }); cue(`Bien · ${rep.score}`, true); }
    RN?.postMessage(JSON.stringify({ tipo: 'rep', ejercicio: $('exercise').value, rep }));
  }

  // ---------- Dibujo ----------
  function drawFrame(pts, live = {}, m = {}) {
    const mirror = $('cam').value === 'user';
    ctx.save();
    if (mirror) { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
    if (video.readyState >= 2) ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.restore();
    if (!pts) return;
    const X = (p) => (mirror ? canvas.width - p.x : p.x);
    const e = ex(), s = sideNow;
    const idx = (n) => LM[n][s === 'izq' ? 0 : 1];
    const w = Math.max(4, canvas.width / 110);
    // esqueleto tenue completo
    ctx.lineWidth = w * 0.6; ctx.strokeStyle = 'rgba(255,255,255,.45)';
    for (const [a, b] of [[11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28]]) {
      if (pts[a].visibility < 0.4 || pts[b].visibility < 0.4) continue;
      ctx.beginPath(); ctx.moveTo(X(pts[a]), pts[a].y); ctx.lineTo(X(pts[b]), pts[b].y); ctx.stroke();
    }
    // segmentos medidos: verde o rojo
    const segs = [];
    for (const l of e.limites) for (const sg of MEASURE_SEGMENTS[l.medida]) segs.push([sg, live[l.medida]]);
    for (const sg of MEASURE_SEGMENTS[e.principal]) segs.push([sg, false]);
    ctx.lineWidth = w; ctx.lineCap = 'round';
    for (const [[a, b], bad] of segs) {
      const A = pts[idx(a)], B = pts[idx(b)];
      ctx.strokeStyle = bad ? '#e5262b' : '#14d07a';
      ctx.beginPath(); ctx.moveTo(X(A), A.y); ctx.lineTo(X(B), B.y); ctx.stroke();
    }
    // ángulo principal junto a la articulación
    const joint = MEASURE_SEGMENTS[e.principal][0][1];
    const J = pts[idx(joint)];
    if (Number.isFinite(m[e.principal])) {
      ctx.fillStyle = '#FF5B1F'; ctx.beginPath(); ctx.arc(X(J), J.y, w * 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.font = `700 ${Math.round(canvas.width / 16)}px system-ui`; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 5;
      const txt = `${Math.round(m[e.principal])}°`;
      ctx.strokeText(txt, X(J) + w * 2.5, J.y - w); ctx.fillText(txt, X(J) + w * 2.5, J.y - w);
    }
  }

  // ---------- Reporte ----------
  let lastReport = null;
  function showReport() {
    const e = ex(), reps = tracker?.reps ?? [], s = tracker?.summary();
    $('report').hidden = false;
    const fecha = new Date().toLocaleString('es-CL');
    $('repTitle').textContent = `${e.nombre} · ${fecha}`;
    if (!s) { $('stats').innerHTML = ''; $('table').innerHTML = '<tr><td>No se contaron repeticiones.</td></tr>'; lastReport = null; return; }
    const cell = (v) => String(v);
    $('stats').innerHTML = [
      ['Repeticiones', s.reps], ['Puntaje medio', s.scoreProm], ['Rango completo', `${s.validas}/${s.reps}`],
      [`${e.ida === 'excentrica' ? 'Bajada' : 'Subida'} media`, `${s.idaProm} s`], [`${e.ida === 'excentrica' ? 'Subida' : 'Bajada'} media`, `${s.vueltaProm} s`], ['Pérdida de velocidad', `${s.perdidaSerie}%`],
    ].map(([k, v]) => `<div><span class="muted">${k}</span><b>${cell(v)}</b></div>`).join('');
    const head = ['Rep', 'Puntaje', 'Rango', `Áng. mín–máx`, e.ida === 'excentrica' ? 'Bajada' : 'Subida', 'Pausa', e.ida === 'excentrica' ? 'Subida' : 'Bajada', 'Vel. °/s', 'Pérdida', 'Correcciones'];
    $('table').innerHTML = `<thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${reps.map((r) => `<tr><td>${r.n}</td><td class="${r.score >= 80 ? 'ok' : 'bad'}">${r.score}</td><td>${r.rangoPct}%</td><td>${r.angMin}–${r.angMax}°</td><td>${r.ida} s</td><td>${r.pausa} s</td><td>${r.vuelta} s</td><td>${r.velConc}</td><td>${r.perdidaVel}%</td><td class="f">${r.fallas.map((f) => f.aviso).join(', ') || '—'}</td></tr>`).join('')}</tbody>`;
    lastReport = { ejercicio: $('exercise').value, nombre: e.nombre, fecha: new Date().toISOString(), lado: sideNow, resumen: s, reps, reglas: e };
    RN?.postMessage(JSON.stringify({ tipo: 'serie', ...lastReport }));
    $('report').scrollIntoView({ behavior: 'smooth' });
  }
  function toCsv() {
    if (!lastReport) return '';
    const h = ['rep', 'puntaje', 'rango_pct', 'ang_min', 'ang_max', 'ida_s', 'pausa_s', 'vuelta_s', 'vel_conc_grados_s', 'perdida_vel_pct', 'correcciones'];
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    return [h.join(','), ...lastReport.reps.map((r) => [r.n, r.score, r.rangoPct, r.angMin, r.angMax, r.ida, r.pausa, r.vuelta, r.velConc, r.perdidaVel, q(r.fallas.map((f) => f.aviso).join('; '))].join(','))].join('\n');
  }
  $('copy').addEventListener('click', async () => {
    if (!lastReport) return;
    const s = lastReport.resumen;
    const txt = `${lastReport.nombre} (${new Date(lastReport.fecha).toLocaleString('es-CL')})\nReps ${s.reps}, puntaje medio ${s.scoreProm}, rango completo ${s.validas}/${s.reps}, pérdida de velocidad ${s.perdidaSerie}%\n\n${toCsv()}`;
    try { await navigator.clipboard.writeText(txt); $('copy').textContent = 'Copiado'; setTimeout(() => ($('copy').textContent = 'Copiar'), 1500); } catch {}
  });
  $('csv').addEventListener('click', () => {
    if (!lastReport) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([toCsv()], { type: 'text/csv' }));
    a.download = `serie-${lastReport.ejercicio}-${lastReport.fecha.slice(0, 10)}.csv`; a.click();
  });
  $('print').addEventListener('click', () => window.print());

  $('start').addEventListener('click', start);
  $('stop').addEventListener('click', stop);
  $('cam').addEventListener('change', () => { if (running) openCamera(); });
  if (RN) {
    // En la app el ejercicio y sus reglas los fija el tratante; el paciente no los cambia.
    for (const id of ['csv', 'print', 'exercise', 'rulesBox']) $(id).hidden = true;
    document.querySelector('header small').textContent = 'MiPauta';
  }
  speechSynthesis?.getVoices?.();
  drawFrame(null);
}
