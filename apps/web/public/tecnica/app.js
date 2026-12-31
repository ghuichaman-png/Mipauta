// Modo cámara: sigue el cuerpo, cuenta y corrige.
import { createLandmarker } from './pose.js';
import { EXERCISES, MEASURE_LABEL, MEASURE_SEGMENTS, LM, BONES, JOINTS, RepTracker, Ema, JumpFilter, chooseSide, isFrontal, measure, measureSeen, framing, shoulderSpread, PERFIL, visibleEnough, visibleRange, smoothingFor, phaseName, ghostPose, ghostProgress, guideAt, bendSide, facing, tempoCue, AHEAD } from './coach.js';
import { $, RN, target, totalSeries, serieText, intParam, clone, pref, savePref, rules, saveRules, fixedRules, ex, say, bones, drawFigure } from './comun.js';

{
  const video = $('video'), canvas = $('canvas'), ctx = canvas.getContext('2d');
  let serie = intParam('serie', 99) || 1;
  function showCount(n) {
    $('count').textContent = String(n);
    if (target) { const s = document.createElement('small'); s.textContent = `/${target}`; $('count').append(s); }
    $('serie').hidden = !totalSeries; $('serie').textContent = serieText(serie);
  }

  let lastReport = null;

  // ---------- Hoja de ajustes ----------
  const VOICES = [['todo', 'Conteo y correcciones'], ['correcciones', 'Solo correcciones'], ['no', 'Sin voz']];
  const SIDES = [['auto', 'Automático'], ['izq', 'Izquierdo'], ['der', 'Derecho']];
  function opts(el, list, current, onPick) {
    el.innerHTML = list.map(([v, l]) => `<button class="opt" data-v="${v}" aria-pressed="${v === current}">${l}</button>`).join('');
    el.onclick = (e) => { const b = e.target.closest('button'); if (b) onPick(b.dataset.v); };
  }
  function renderSettings() {
    opts($('exOpts'), Object.entries(EXERCISES).map(([k, v]) => [k, v.nombre]), pref.ejercicio, (v) => { pref.ejercicio = v; savePref(); onExercise(); renderSettings(); });
    opts($('sideOpts'), SIDES, pref.lado, (v) => { pref.lado = v; savePref(); renderSettings(); });
    opts($('voiceOpts'), VOICES, pref.voz, (v) => { pref.voz = v; savePref(); renderSettings(); renderVoice(); });
    $('metro').setAttribute('aria-pressed', String(pref.metro));
    $('figOn').setAttribute('aria-pressed', String(pref.figura));
    $('ghostOn').setAttribute('aria-pressed', String(pref.fantasma));
    $('model').setAttribute('aria-pressed', String(pref.modelo === 'full'));
    renderRules();
  }
  function renderRules() {
    const e = ex(), L = MEASURE_LABEL[e.principal];
    const exc = e.ida === 'excentrica';
    const f = [
      `<label>${L}: ángulo de inicio (°)<input type="number" data-k="reposo" value="${e.reposo}"></label>`,
      `<label>${L}: ángulo a alcanzar (°)<input type="number" data-k="meta" value="${e.meta}"></label>`,
      `<label>Tiempo mínimo ${exc ? 'excéntrica' : 'concéntrica'} (s)<input type="number" step="0.1" data-t="ida" value="${e.tempo.ida}"></label>`,
      `<label>Tiempo mínimo ${exc ? 'concéntrica' : 'excéntrica'} (s)<input type="number" step="0.1" data-t="vuelta" value="${e.tempo.vuelta}"></label>`,
      `<label>Guía: pausa al final del recorrido (s)<input type="number" step="0.1" min="0" data-t="pausa" value="${e.tempo.pausa ?? 0}"></label>`,
    ];
    if (e.troncoTibia != null) f.push(`<label>Guía: grados de tronco por grado de tibia<input type="number" step="0.1" min="0" data-k="troncoTibia" value="${e.troncoTibia}"></label>`);
    e.limites.forEach((l, i) => {
      const kind = l.max != null ? 'max' : l.min != null ? 'min' : 'maxCambio';
      const txt = kind === 'max' ? 'máximo (°)' : kind === 'min' ? 'mínimo (°)' : 'cambio máximo desde el inicio (°)';
      f.push(`<label>${MEASURE_LABEL[l.medida]}: ${txt}<input type="number" data-l="${i}" data-kind="${kind}" value="${l[kind]}"></label>`);
    });
    $('rules').innerHTML = f.join('');
  }
  $('rules').addEventListener('change', (ev) => {
    const el = ev.target, v = parseFloat(el.value), e = ex();
    if (!Number.isFinite(v)) return;
    if (el.dataset.k) e[el.dataset.k] = v;
    else if (el.dataset.t) e.tempo[el.dataset.t] = v;
    else if (el.dataset.l) e.limites[+el.dataset.l][el.dataset.kind] = v;
    saveRules();
  });
  $('reset').onclick = () => { rules[pref.ejercicio] = clone(EXERCISES[pref.ejercicio]); saveRules(); renderRules(); };
  $('metro').onclick = () => { pref.metro = !pref.metro; savePref(); renderSettings(); };
  $('figOn').onclick = () => { pref.figura = !pref.figura; savePref(); renderSettings(); layoutGuide(); };
  $('ghostOn').onclick = () => { pref.fantasma = !pref.fantasma; savePref(); renderSettings(); };
  $('model').onclick = () => { pref.modelo = pref.modelo === 'full' ? 'lite' : 'full'; savePref(); renderSettings(); loadModel(); };
  const openSheet = (id, on) => $(id).classList.toggle('open', on);
  $('settings').onclick = () => { if (state !== 'idle') return; renderSettings(); openSheet('setSheet', true); };
  $('exName').onclick = $('settings').onclick;
  $('closeSet').onclick = () => openSheet('setSheet', false);

  function onExercise() {
    const e = ex();
    $('exName').textContent = `${e.nombre} · ${e.vista.toLowerCase()}`;
    for (const k in smooth) delete smooth[k];
    resetGuide(); layoutGuide();
  }

  // ---------- Voz y sonido ----------
  function renderVoice() {
    $('voice').setAttribute('aria-label', `Voz: ${VOICES.find((v) => v[0] === pref.voz)[1]}`);
    $('wave').toggleAttribute('hidden', pref.voz === 'no');
    $('mutex').toggleAttribute('hidden', pref.voz !== 'no');
    $('voice').style.opacity = pref.voz === 'correcciones' ? '0.85' : '1';
  }
  $('voice').onclick = () => {
    const i = VOICES.findIndex((v) => v[0] === pref.voz);
    pref.voz = VOICES[(i + 1) % VOICES.length][0]; savePref(); renderVoice();
    cue(VOICES.find((v) => v[0] === pref.voz)[1], 'info');
  };
  let audio;
  function tick(freq = 880, dur = 0.06) {
    try {
      audio ??= new AudioContext();
      const o = audio.createOscillator(), g = audio.createGain();
      o.frequency.value = freq; g.gain.value = 0.15; o.connect(g); g.connect(audio.destination);
      o.start(); o.stop(audio.currentTime + dur);
    } catch {}
  }
  let cueTimer;
  function cue(text, kind = 'bad', ms = 1600, detail = '') {
    const c = $('cue'); c.textContent = text;
    if (detail) { const d = document.createElement('small'); d.textContent = detail; c.append(d); }
    c.classList.toggle('good', kind === 'good'); c.classList.toggle('info', kind === 'info'); c.classList.add('on');
    clearTimeout(cueTimer); if (ms) cueTimer = setTimeout(() => c.classList.remove('on'), ms);
  }
  const hideCue = () => { clearTimeout(cueTimer); $('cue').classList.remove('on'); };

  // ---------- Modelo y cámara ----------
  let landmarker = null, loadedModel = null, loading = null;
  async function loadModel() {
    const which = pref.modelo;
    if (landmarker && loadedModel === which) return;
    loading = (async () => {
      landmarker = await createLandmarker(which);
      loadedModel = which;
    })();
    return loading;
  }
  let stream = null;
  async function openCamera() {
    const vertical = innerHeight >= innerWidth;
    const open = async (swap) => {
      stream?.getTracks().forEach((t) => t.stop());
      const [w, h] = vertical !== swap ? [720, 1280] : [1280, 720];
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: pref.cam, width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: 30 } },
      });
      video.srcObject = stream;
      await video.play();
      return (video.videoHeight >= video.videoWidth) === vertical;
    };
    // Según el celular, pedir 720 × 1280 entrega la imagen de pie o acostada. Si no calza con la pantalla,
    // se pide al revés y se recuerda lo que funcionó en este dispositivo.
    if (!(await open(!!pref.swap))) {
      const ok = await open(!pref.swap).catch(() => null);
      if (ok) { pref.swap = !pref.swap; savePref(); }
      else if (ok === null) await open(!!pref.swap);
    }
    fitCanvas();
  }
  const setBusy = () => { $('stage').classList.toggle('running', state === 'running' || state === 'done'); };
  function fitCanvas() {
    const w = video.videoWidth || 720, h = video.videoHeight || 1280;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }
  $('flip').onclick = async () => { pref.cam = pref.cam === 'user' ? 'environment' : 'user'; savePref(); try { await openCamera(); } catch {} };

  // ---------- Estados: idle (vista previa), framing (esperando encuadre), running (serie) ----------
  let finishTimer, lastT = 0, spreadT = 0;
  let state = 'idle', tracker = null, sideNow = 'izq', wakeLock = null;
  const smooth = {}, jumps = {};
  let frames = 0, fpsT = performance.now(), lastVideoTime = -1, lastTick = 0;
  let pendingMsg = '', pendingSince = 0, badSince = 0;
  let okSince = 0, lostSince = 0, lastFrameMsg = '', pideGirar = false, loopOn = false, framingStart = 0;

  // ---------- Guía de la repetición: tarjeta y fantasma ----------
  // rest: puntos en reposo (suavizados); rep: la repetición en curso { ini, giro, t0, ahead, warned }. Nada se guarda.
  let rest = null, guide = null, look = 1;
  const other = (s) => (s === 'izq' ? 'der' : 'izq');
  function bodyPoints(pts, lado) {
    const s = lado === 'izq' ? 0 : 1, out = {};
    for (const n of JOINTS) out[n] = { x: pts[LM[n][s]].x, y: pts[LM[n][s]].y };
    return out;
  }
  // Puntos en reposo de los dos lados, suavizados
  function learnRest(pts) {
    const now = { izq: bodyPoints(pts, 'izq'), der: bodyPoints(pts, 'der') };
    if (!rest) { rest = now; return; }
    for (const s in now) for (const n in now[s]) {
      const a = rest[s][n], b = now[s][n];
      a.x += 0.3 * (b.x - a.x); a.y += 0.3 * (b.y - a.y);
    }
  }
  function resetGuide() { rest = null; guide = null; showGuide(guideAt(ex(), 'reposo')); }

  // Avanza la guía con la fase del contador. Devuelve las poses del fantasma (una por brazo), o null en reposo.
  function stepGuide(pts, p, pOtro, t, side) {
    const e = ex(), fase = tracker.phase;
    if (fase === 'reposo') {
      if (guide) rest = null;
      learnRest(pts);
      guide = null; showGuide(guideAt(e, fase));
      return null;
    }
    if (!guide) {
      const now = bodyPoints(pts, side), giro = bendSide(now, e); // con la articulación ya doblada se sabe hacia dónde mira
      guide = { ini: rest?.[side] ?? now, giro, ambos: false, otro: rest?.[other(side)] ?? bodyPoints(pts, other(side)), t0: Math.max(tracker.rep.t0, t - 0.5), warned: false };
      look = facing(giro, e);
    }
    // De frente: si el otro brazo también sube, la guía muestra los dos
    if (isFrontal(e) && fase === 'ida' && pOtro > 0.25 && pOtro > p * 0.6) guide.ambos = true;
    const now = guideAt(e, fase, { ida: t - guide.t0, vuelta: t - tracker.rep.tHoldEnd, p });
    guide.ahead = fase === 'ida' && Math.min(1, p) - ghostProgress(guide.ini, e, now.g) > AHEAD;
    if (guide.ahead && !guide.warned) {
      guide.warned = true;
      const aviso = tempoCue(e);
      cue(aviso, 'bad', 1600); say(aviso, { gap: 8000 });
    }
    showGuide(now);
    if (!pref.fantasma) return null;
    const poses = [ghostPose(guide.ini, e, now.g, guide.giro)];
    if (guide.ambos) poses.push(ghostPose(guide.otro, e, now.g, -guide.giro));
    return poses;
  }

  const fig = $('figure');
  function showGuide(now) {
    $('word').textContent = now.palabra; $('secs').textContent = now.detalle;
    if (!pref.figura) return;
    drawFigure(fig, 116, fig.clientHeight || 156, ex(), now.g, { ambos: guide?.ambos, dir: pref.cam === 'user' ? -look : look });
  }
  // Tarjeta completa o solo texto, y el aviso siempre debajo de ella.
  function layoutGuide() {
    fig.hidden = !pref.figura; $('guide').classList.toggle('text', !pref.figura);
    showGuide(guideAt(ex(), 'reposo'));
    const y = Math.max(innerHeight * 0.34, $(state === 'idle' ? 'angle' : 'guide').getBoundingClientRect().bottom + 12);
    $('stage').style.setProperty('--cue', `${Math.round(Math.min(y, innerHeight - 170))}px`);
  }
  addEventListener('resize', layoutGuide);

  async function boot() {
    renderVoice(); onExercise(); showCount(0);
    $('introText').textContent = 'Preparando la cámara…';
    try {
      await openCamera();
      $('introText').textContent = 'Cargando el seguimiento del cuerpo…';
      await loadModel();
      $('intro').hidden = true;
      if (!loopOn) { loopOn = true; requestAnimationFrame(loop); }
    } catch (e) {
      $('intro').hidden = false;
      $('introText').textContent = e?.name === 'NotAllowedError'
        ? 'Sin permiso para usar la cámara. Actívalo y toca Iniciar.'
        : 'No pude abrir la cámara o el seguimiento. Toca Iniciar para reintentar.';
    }
  }

  async function start() {
    if (!stream || !landmarker) { await boot(); if (!stream || !landmarker) return; }
    openSheet('report', false); openSheet('setSheet', false);
    try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {}
    tracker = new RepTracker(ex()); resetGuide();
    clearTimeout(finishTimer); showCount(0);
    state = 'framing'; setBusy(); sideNow = null; okSince = badSince = 0; lastFrameMsg = pendingMsg = ''; pideGirar = false;
    $('go').textContent = 'Terminar'; $('go').classList.add('stop');
    $('exName').hidden = true;
    cue('Ponte en posición', 'info', 0, `${ex().vista}. Celular de pie, a la altura de la cadera y a 2 o 3 metros`);
    framingStart = performance.now() / 1000;
    say(`${ex().nombre}${target ? `, ${target} repeticiones` : ''}. ${isFrontal(ex()) ? 'Ponte de frente' : 'Ponte de perfil'} al celular`, { always: true });
  }

  function stop() {
    clearTimeout(finishTimer);
    state = 'idle'; setBusy(); $('force').hidden = true; $('exName').hidden = false;
    try { wakeLock?.release(); } catch {}
    $('go').textContent = 'Iniciar'; $('go').classList.remove('stop');
    $('phase').textContent = 'Listo'; hideCue(); resetGuide();
    showReport();
  }
  $('go').onclick = () => {
    if (state !== 'idle') return stop();
    nextSerie(); start();
  };
  // Una serie con repeticiones ya cerrada hace avanzar el número al empezar otra.
  function nextSerie() { if (lastReport) { serie++; lastReport = null; } }

  function loop() {
    if (stream && landmarker && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
      lastVideoTime = video.currentTime;
      fitCanvas(); // algunos celulares cambian el tamaño de la imagen después de abrir la cámara
      const now = performance.now();
      const lms = landmarker.detectForVideo(video, now).landmarks?.[0];
      frames++;
      if (now - fpsT > 1000) { $('fps').textContent = `${Math.round(frames * 1000 / (now - fpsT))} cps`; frames = 0; fpsT = now; }
      process(lms, now / 1000);
    }
    requestAnimationFrame(loop);
  }

  const toPx = (lms) => lms.map((l) => ({ x: l.x * canvas.width, y: l.y * canvas.height, visibility: l.visibility ?? 1 }));

  function process(lms, t) {
    const e = ex();
    if (!lms) { onFrame({ ok: false, msg: 'No te veo', hint: 'Ponte donde el celular te vea completo', box: null }, t, false); drawFrame(null); return; }
    const pts = toPx(lms), m = {}, alpha = smoothingFor(lastT ? t - lastT : 0);
    lastT = t;
    const angs = {};
    for (const s of ['izq', 'der']) {
      const k = `${s}-${e.principal}`;
      const a = visibleEnough(lms, e, s, 0.35) ? (jumps[k] ??= new JumpFilter()).push(measure(e.principal, pts, s, e), t) : null;
      angs[s] = a === null ? NaN : (smooth[k] ??= new Ema(0.5)).push(a, alpha) ?? NaN;
    }
    // El lado queda fijo mientras dura la repetición
    if (pref.lado !== 'auto') sideNow = pref.lado;
    else if (!sideNow || state !== 'running' || tracker.phase === 'reposo') sideNow = chooseSide(lms, e, sideNow, angs);
    const aspect = canvas.width / canvas.height;
    const ancho = shoulderSpread(lms, aspect);
    if (Number.isFinite(ancho)) spreadT = t;
    else if (t - spreadT > 1) delete smooth.spread; // hace rato que no se ven hombros y caderas: no se supone nada
    const spread = (smooth.spread ??= new Ema(0.5)).push(ancho, alpha * 0.4) ?? NaN; // más lento que los ángulos: un giro real dura
    const fr = framing(lms, e, sideNow, visibleRange(canvas.width, canvas.height, innerWidth, innerHeight), aspect, spread, state === 'running' ? PERFIL.serie : PERFIL.empezar);
    const trackable = !fr.girar && visibleEnough(lms, e, sideNow, 0.35); // basta con ver la articulación principal, y de perfil si corresponde
    onFrame(fr, t, trackable, isFrontal(e) || spread <= PERFIL.empezar);
    m[e.principal] = angs[sideNow];
    for (const { medida: k } of e.limites) {
      // sin ver bien sus puntos no se corrige: evita avisos inventados
      if (!measureSeen(lms, k, sideNow, e)) { m[k] = NaN; continue; }
      m[k] = (smooth[`${sideNow}-${k}`] ??= new Ema(0.5)).push(measure(k, pts, sideNow, e), alpha);
    }
    if (Number.isFinite(m[e.principal])) $('angle').textContent = `${MEASURE_LABEL[e.principal]} ${Math.round(m[e.principal])}°`;
    let live = {}, ghost = null;
    if (state === 'running' && trackable) {
      const evs = tracker.feed(t, m);
      live = tracker.liveFaults(m);
      for (const ev of evs) {
        if (ev.tipo === 'limite') { cue(ev.limite.aviso, 'bad', 2200, ev.limite.detalle); say(ev.limite.aviso, { gap: 6000 }); }
        if (ev.tipo === 'rep') onRep(ev.rep);
      }
      $('phase').textContent = phaseName(e, tracker.phase); $('phase').classList.remove('pausa');
      if (state === 'running') ghost = stepGuide(pts, tracker.progress(m[e.principal]), tracker.progress(angs[other(sideNow)]), t, sideNow);
      if (pref.metro && tracker.phase !== 'reposo' && t - lastTick >= 1) { lastTick = t; tick(tracker.phase === 'ida' ? 880 : 660); }
    }
    drawFrame(pts, live, m, fr, ghost);
  }

  // Encuadre: antes de partir pide ver todo; durante la serie basta con la articulación principal.
  // Cada aviso se muestra y se dice una vez cuando cambia, no en cada cuadro.
  function beginSet() {
    state = 'running'; setBusy(); tracker.reset(); resetGuide(); $('force').hidden = true;
    tick(988, 0.15); cue('¡Comienza!', 'good'); say('Comienza', { always: true });
  }
  $('force').onclick = () => { if (state === 'framing') beginSet(); };
  // orientado: se comprobó que está en la posición del ejercicio. Sin eso no se ofrece partir igual.
  function onFrame(fr, t, trackable, orientado = false) {
    if (state === 'idle' || state === 'done') return;
    if (state === 'framing') {
      if (fr.ok) {
        okSince ||= t; badSince = 0; pendingMsg = '';
        if (t - okSince > 0.8) beginSet();
        else if (lastFrameMsg !== 'ok') { lastFrameMsg = 'ok'; cue('Te veo bien. Quédate quieto', 'good', 0, fr.hint); }
        return;
      }
      badSince ||= t;
      if (okSince && t - badSince < 0.3) return; // un cuadro malo no reinicia la espera
      okSince = 0;
      // Si tras 6 s no logra el encuadre completo pero sí se ve la articulación principal, ofrece partir igual.
      $('force').hidden = !(trackable && orientado && !pideGirar && t - framingStart > 6);
      // El mensaje cambia solo si el problema se mantiene: así no alterna entre "acércate" y "aléjate"
      if (fr.msg !== pendingMsg) { pendingMsg = fr.msg; pendingSince = t; }
      if (fr.msg !== lastFrameMsg && (!lastFrameMsg || t - pendingSince > 0.7)) { lastFrameMsg = fr.msg; pideGirar = !!fr.girar; cue(fr.msg, 'info', 0, fr.hint); say(`${fr.msg}. ${fr.hint}`, { gap: 15000 }); }
      return;
    }
    // durante la serie
    if (trackable) {
      if (lostSince) { lostSince = 0; hideCue(); lastFrameMsg = ''; }
      return;
    }
    lostSince ||= t;
    if (t - lostSince < 1.5) return; // pérdidas breves: no interrumpir
    tracker.reset(); resetGuide(); $('phase').textContent = 'Pausa'; $('phase').classList.add('pausa');
    if (lastFrameMsg !== 'lost') { lastFrameMsg = 'lost'; cue(fr.msg, 'info', 0, fr.hint); say(fr.msg, { gap: 15000 }); }
  }

  const NUM = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince'];
  function onRep(rep) {
    showCount(rep.n);
    if (target && rep.n >= target) return finishSet(rep);
    const first = rep.fallas[0];
    const n = NUM[rep.n] ?? String(rep.n);
    if (first) { cue(first.aviso, 'bad', 2400, first.detalle); say(pref.voz === 'todo' ? `${n}. ${first.aviso}` : first.aviso, { always: pref.voz === 'todo', gap: 8000 }); }
    else { cue(`Bien · ${rep.score}`, 'good', 900); if (pref.voz === 'todo') say(n, { always: true }); else tick(1320, 0.05); }
    RN?.postMessage(JSON.stringify({ tipo: 'rep', ejercicio: pref.ejercicio, rep }));
  }

  // Llegó a la meta: avisa, deja de contar y cierra la serie sola.
  function finishSet(rep) {
    state = 'done'; resetGuide();
    RN?.postMessage(JSON.stringify({ tipo: 'rep', ejercicio: pref.ejercicio, rep }));
    const last = totalSeries && serie >= totalSeries;
    tick(1320, 0.25);
    cue(`¡Listo! ${rep.n} de ${target}`, 'good', 0, last ? 'Terminaste todas las series' : totalSeries ? `${serieText(serie)} completa` : 'Serie completa');
    say(last ? 'Listo, terminaste todas las series' : 'Listo, serie completa. Descansa', { always: true });
    finishTimer = setTimeout(stop, 2500);
  }

  // ---------- Dibujo ----------
  function drawFrame(pts, live = {}, m = {}, fr = null, ghost = null) {
    const mirror = pref.cam === 'user';
    ctx.save();
    if (mirror) { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
    if (video.readyState >= 2) ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.restore();
    if (!pts) return;
    const X = (p) => (mirror ? canvas.width - p.x : p.x);
    const e = ex(), idx = (n) => LM[n][sideNow === 'izq' ? 0 : 1];
    const w = Math.max(4, canvas.width / 100);
    // guía de encuadre mientras no corre la serie
    if (fr?.box && state !== 'running') {
      const pad = 0.06;
      const x0 = (mirror ? 1 - fr.box.x1 : fr.box.x0) - pad, x1 = (mirror ? 1 - fr.box.x0 : fr.box.x1) + pad;
      ctx.setLineDash(fr.ok ? [] : [18, 12]); ctx.lineWidth = w * 0.7; ctx.strokeStyle = fr.ok ? '#14d07a' : '#ffffffaa';
      ctx.strokeRect(x0 * canvas.width, (fr.box.y0 - pad) * canvas.height, (x1 - x0) * canvas.width, (fr.box.y1 - fr.box.y0 + 2 * pad) * canvas.height);
      ctx.setLineDash([]);
    }
    if (fr?.parts && state !== 'running') {
      for (const p of fr.parts) {
        if (!p.l) continue;
        const x = (mirror ? 1 - p.l.x : p.l.x) * canvas.width, y = Math.min(0.98, Math.max(0.02, p.l.y)) * canvas.height;
        ctx.fillStyle = p.ok ? '#14d07a' : '#e5262b';
        ctx.beginPath(); ctx.arc(x, y, w * 1.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = w * 0.6; ctx.strokeStyle = 'rgba(255,255,255,.45)';
    // con el fantasma en pantalla no se dibuja el resto del cuerpo: serían dos esqueletos blancos
    if (!ghost) for (const [a, b] of [[11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28]]) {
      if (pts[a].visibility < 0.4 || pts[b].visibility < 0.4) continue;
      ctx.beginPath(); ctx.moveTo(X(pts[a]), pts[a].y); ctx.lineTo(X(pts[b]), pts[b].y); ctx.stroke();
    }
    if (ghost) {
      for (const pose of ghost) { // sin cabeza: taparía la cara
        const G = {};
        for (const n in pose) G[n] = { x: X(pose[n]), y: pose[n].y };
        ctx.lineWidth = w * 3; ctx.strokeStyle = 'rgba(255,255,255,.55)';
        bones(ctx, G, BONES);
        ctx.fillStyle = '#fff';
        for (const n of JOINTS) if (G[n]) { ctx.beginPath(); ctx.arc(G[n].x, G[n].y, w * 1.1, 0, Math.PI * 2); ctx.fill(); }
      }
    }
    if (!sideNow) return;
    const segs = [];
    for (const l of e.limites) for (const sg of MEASURE_SEGMENTS[l.medida]) segs.push([sg, live[l.medida]]);
    for (const sg of MEASURE_SEGMENTS[e.principal]) segs.push([sg, false]);
    ctx.lineWidth = w;
    for (const [[a, b], bad] of segs) {
      const A = pts[idx(a)], B = pts[idx(b)];
      ctx.strokeStyle = bad || (state === 'running' && guide?.ahead) ? '#e5262b' : '#14d07a';
      ctx.beginPath(); ctx.moveTo(X(A), A.y); ctx.lineTo(X(B), B.y); ctx.stroke();
    }
    const J = pts[idx(MEASURE_SEGMENTS[e.principal][0][1])];
    if (Number.isFinite(m[e.principal])) {
      ctx.fillStyle = '#FF5B1F'; ctx.beginPath(); ctx.arc(X(J), J.y, w * 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.font = `800 ${Math.round(canvas.width / 13)}px system-ui`; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 6;
      const txt = `${Math.round(m[e.principal])}°`;
      ctx.strokeText(txt, X(J) + w * 2.5, J.y - w); ctx.fillText(txt, X(J) + w * 2.5, J.y - w);
    }
  }

  // ---------- Reporte ----------
  // Los avisos los escribe el tratante y llegan en la dirección: se muestran como texto, nunca como HTML.
  const esc = (t) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  function showReport() {
    const e = ex(), reps = tracker?.reps ?? [], s = tracker?.summary();
    $('repTitle').textContent = `${totalSeries ? `${serieText(serie)} · ` : ''}${e.nombre} · ${new Date().toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' })}`;
    openSheet('report', true);
    if (!s) { $('stats').innerHTML = ''; $('table').innerHTML = '<tr><td>No se contaron repeticiones.</td></tr>'; lastReport = null; return; }
    const exc = e.ida === 'excentrica';
    $('stats').innerHTML = [
      ['Repeticiones', target ? `${s.reps}/${target}` : s.reps], ['Puntaje medio', s.scoreProm], ['Rango completo', `${s.validas}/${s.reps}`],
      [`${exc ? 'Bajada' : 'Subida'} media`, `${s.idaProm} s`], [`${exc ? 'Subida' : 'Bajada'} media`, `${s.vueltaProm} s`], ['Pérdida de velocidad', `${s.perdidaSerie}%`],
    ].map(([k, v]) => `<div><span class="meta">${k}</span><b>${v}</b></div>`).join('');
    const head = ['Rep', 'Puntaje', 'Rango', 'Áng. mín–máx', exc ? 'Bajada' : 'Subida', 'Pausa', exc ? 'Subida' : 'Bajada', 'Vel. °/s', 'Pérdida', 'Correcciones'];
    $('table').innerHTML = `<thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${reps.map((r) => `<tr><td>${r.n}</td><td class="${r.score >= 80 ? 'good' : 'badt'}">${r.score}</td><td>${r.rangoPct}%</td><td>${r.angMin}–${r.angMax}°</td><td>${r.ida} s</td><td>${r.pausa} s</td><td>${r.vuelta} s</td><td>${r.velConc}</td><td>${r.perdidaVel}%</td><td class="f">${r.fallas.map((f) => esc(f.detalle ? `${f.aviso} (${f.detalle})` : f.aviso)).join(', ') || '—'}</td></tr>`).join('')}</tbody>`;
    lastReport = { ejercicio: pref.ejercicio, nombre: e.nombre, fecha: new Date().toISOString(), lado: sideNow, resumen: s, reps, reglas: e };
    $('again').textContent = !totalSeries ? 'Nueva serie' : serie < totalSeries ? `Empezar serie ${serie + 1}` : 'Hacer otra serie';
    RN?.postMessage(JSON.stringify({ tipo: 'serie', ...lastReport }));
  }
  function toCsv() {
    if (!lastReport) return '';
    const h = ['rep', 'puntaje', 'rango_pct', 'ang_min', 'ang_max', 'ida_s', 'pausa_s', 'vuelta_s', 'vel_conc_grados_s', 'perdida_vel_pct', 'correcciones'];
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    return [h.join(','), ...lastReport.reps.map((r) => [r.n, r.score, r.rangoPct, r.angMin, r.angMax, r.ida, r.pausa, r.vuelta, r.velConc, r.perdidaVel, q(r.fallas.map((f) => f.aviso).join('; '))].join(','))].join('\n');
  }
  $('copy').onclick = async () => {
    if (!lastReport) return;
    const s = lastReport.resumen;
    const txt = `${lastReport.nombre} (${new Date(lastReport.fecha).toLocaleString('es-CL')})\nReps ${s.reps}, puntaje medio ${s.scoreProm}, rango completo ${s.validas}/${s.reps}, pérdida de velocidad ${s.perdidaSerie}%\n\n${toCsv()}`;
    try { await navigator.clipboard.writeText(txt); $('copy').textContent = 'Copiado'; setTimeout(() => ($('copy').textContent = 'Copiar'), 1500); } catch {}
  };
  $('csv').onclick = () => {
    if (!lastReport) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([toCsv()], { type: 'text/csv' }));
    a.download = `serie-${lastReport.ejercicio}-${lastReport.fecha.slice(0, 10)}.csv`; a.click();
  };
  $('print').onclick = () => window.print();
  $('again').onclick = () => { openSheet('report', false); nextSerie(); start(); };

  if (RN) for (const id of ['csv', 'print', 'exBox', 'rulesBox']) $(id).hidden = true;
  if (fixedRules) $('exBox').hidden = $('rulesBox').hidden = true; // lo que definió el tratante no se cambia aquí
  boot();
}
