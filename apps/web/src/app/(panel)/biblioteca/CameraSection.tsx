'use client';

import { CAMERA_KEYS, encodeRules, LIMIT_KINDS, type CameraKey, type LimitKind } from '@app/shared';
import QRCode from 'qrcode';
import { useState } from 'react';
import { Button, Input, Select } from '@/components/ui';
import type { Coach, CoachExercise } from '@/lib/coach';
import { draftToRules, hasCamera, hasFigure, rulesToDraft, rulesValid, type ExerciseDraft, type LimitDraft, type RulesDraft } from '@/lib/exerciseDraft';
import { choiceClasses, ErrorText, Hint, Label, Switch } from './formParts';
import { RepClock, RepFigure } from './RepFigure';

const KIND_LABEL: Record<LimitKind, string> = { max: 'no más de', min: 'no menos de', maxCambio: 'que no cambie más de' };

interface Props {
  d: ExerciseDraft;
  coach: Coach | null | undefined;
  /** El movimiento elegido con lo que está escrito, para dibujarlo. */
  ex: CoachExercise | null;
  err: (key: string) => string | undefined;
  set: (patch: Partial<ExerciseDraft>, ...edited: string[]) => void;
  touch: (key: string) => void;
}

export function CameraSection({ d, coach, ex, err, set, touch }: Props) {
  if (d.tipo !== 'reps') {
    return (
      <p className="rounded-md bg-surface-container p-3.5 text-body-md text-on-surface">
        La figura y la cámara siguen repeticiones, así que solo se usan con ejercicios de tipo <b>Repeticiones</b>. Para usarlas, cambia el tipo en Dosis.
      </p>
    );
  }
  const pick = (move: CameraKey) => {
    const from = d.move && coach ? coach.EXERCISES[d.move].nombre : '';
    const tpl = coach?.EXERCISES[move];
    set({ move, rules: null, ...(tpl && (!d.title.trim() || d.title === from) ? { title: tpl.nombre } : {}) }, 'move', 'rango', 'tempo');
    touch('camera_key');
  };
  return (
    <>
      <Switch
        checked={d.figOn}
        onChange={(on) => set({ figOn: on, camOn: on && d.camOn })}
        title="Figura que hace el ejercicio"
        sub="El paciente la ve antes de empezar y puede hacer las series siguiéndola, al ritmo que definas."
      />
      <Switch
        checked={d.figOn && d.camOn}
        onChange={(on) => set({ camOn: on, figOn: on || d.figOn })}
        title="Revisión con cámara"
        sub="Además cuenta las repeticiones, mide el recorrido y corrige por voz. No graba video."
      />
      {d.figOn && coach === null && <ErrorText>No se pudo cargar la figura. Revisa tu conexión y recarga la página.</ErrorText>}
      {d.figOn && coach === undefined && <Hint>Cargando la figura…</Hint>}
      {d.figOn && coach && (
        <>
          <div className="flex flex-col gap-gutter-sm">
            <h3 className="text-label-md text-on-surface">
              <Label sug={d.sug.includes('move')}>Movimiento</Label>
            </h3>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-2.5">
              {CAMERA_KEYS.map((k) => {
                const m = coach.EXERCISES[k], on = d.move === k;
                return (
                  <button key={k} type="button" aria-pressed={on} onClick={() => pick(k)} className={`flex flex-col items-center gap-0.5 p-2.5 !text-center ${choiceClasses(on)}`}>
                    <span className="grid h-[92px] w-full place-items-center rounded-control bg-ink">
                      <RepFigure coach={coach} ex={m} g={m.meta > m.reposo && m.principal === 'rodilla' ? 0 : 1} className="h-[84px] w-auto" />
                    </span>
                    <span className="text-label-md">{m.nombre}</span>
                    <span className="text-label-sm font-normal opacity-80">{m.vista}</span>
                  </button>
                );
              })}
            </div>
            <ErrorText>{err('camera_key')}</ErrorText>
            <Hint>Por ahora la figura y la cámara saben hacer estos 4. Cada uno trae valores de partida para que los revises; no son un criterio clínico.</Hint>
          </div>
          {hasFigure(d) && ex && d.move && <RulesEditor d={d} coach={coach} tpl={coach.EXERCISES[d.move]} ex={ex} err={err} set={set} touch={touch} />}
        </>
      )}
    </>
  );
}

function RulesEditor({ d, coach, tpl, ex, err, set, touch }: Omit<Props, 'coach' | 'ex'> & { coach: Coach; tpl: CoachExercise; ex: CoachExercise }) {
  const r = d.rules ?? rulesToDraft(tpl, tpl);
  const camera = hasCamera(d);
  const down = tpl.ida === 'excentrica';
  const change = (patch: Partial<RulesDraft>, ...edited: string[]) => set({ rules: { ...r, ...patch } }, ...edited);
  const limit = (i: number, patch: Partial<LimitDraft>) => change({ limites: r.limites.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  return (
    <div className="grid items-start gap-gutter-lg sm:grid-cols-[minmax(0,1fr)_240px]">
      <div className="flex flex-col gap-gutter-md">
        <div>
          <h3 className="text-title-md text-on-surface">
            <Label sug={d.sug.includes('rango')}>Recorrido · {coach.MEASURE_LABEL[tpl.principal]}</Label>
          </h3>
          <Hint>
            {tpl.principal === 'abduccionHombro'
              ? 'Ángulo al empezar y ángulo que debe alcanzar. 0° es el brazo pegado al cuerpo; 90°, a la altura del hombro.'
              : 'Ángulo al empezar y ángulo que debe alcanzar. 180° es la articulación estirada.'}
          </Hint>
        </div>
        <div className="grid grid-cols-2 gap-gutter-md">
          <Input label="Inicio (°)" type="number" min={0} max={180} value={r.reposo} onChange={(e) => change({ reposo: e.target.value }, 'rango')} onBlur={() => touch('rango')} />
          <Input label="Meta (°)" type="number" min={0} max={180} value={r.meta} onChange={(e) => change({ meta: e.target.value }, 'rango')} onBlur={() => touch('rango')} />
        </div>
        <input
          type="range"
          aria-label="Meta en grados"
          min={0}
          max={180}
          value={r.meta || tpl.meta}
          onChange={(e) => {
            change({ meta: e.target.value }, 'rango');
            touch('rango');
          }}
          className="w-full accent-signal"
        />
        <ErrorText>{err('rango')}</ErrorText>

        <div>
          <h3 className="text-title-md text-on-surface">
            <Label sug={d.sug.includes('tempo')}>Ritmo</Label>
          </h3>
          <Hint>Segundos de cada fase. La figura los cumple siempre{camera ? ' y la cámara avisa si el paciente va más rápido' : ''}.</Hint>
        </div>
        <div className="grid grid-cols-3 items-end gap-gutter-sm">
          <Input label={down ? 'Bajar (s)' : 'Subir (s)'} type="number" step={0.5} min={0.3} max={10} value={r.ida} onChange={(e) => change({ ida: e.target.value }, 'tempo')} onBlur={() => touch('tempo')} />
          <Input label={down ? 'Pausa abajo (s)' : 'Pausa arriba (s)'} type="number" step={0.5} min={0} max={10} value={r.pausa} onChange={(e) => change({ pausa: e.target.value }, 'tempo')} onBlur={() => touch('tempo')} />
          <Input label={down ? 'Subir (s)' : 'Bajar (s)'} type="number" step={0.5} min={0.3} max={10} value={r.vuelta} onChange={(e) => change({ vuelta: e.target.value }, 'tempo')} onBlur={() => touch('tempo')} />
        </div>
        <ErrorText>{err('tempo')}</ErrorText>

        {camera && (
          <>
            <Input label="Si no llega a la meta, la cámara avisa" maxLength={40} value={r.msgRango} error={err('msgRango')} onChange={(e) => change({ msgRango: e.target.value })} onBlur={() => touch('msgRango')} />
            <div>
              <h3 className="text-title-md text-on-surface">Avisos de técnica</h3>
              <Hint>Qué revisa la cámara además del recorrido. El aviso corto es lo que dice la voz.</Hint>
            </div>
            {r.limites.map((l, i) => (
              <fieldset key={l.medida} className="flex flex-col gap-2.5 rounded-md border-[1.5px] border-outline-variant p-3">
                <legend className="sr-only">{coach.MEASURE_LABEL[l.medida]}</legend>
                <Switch checked={l.on} onChange={(on) => limit(i, { on })} title={coach.MEASURE_LABEL[l.medida]} sub={l.on ? 'Activo' : 'Apagado: la cámara no lo revisa'} />
                {l.on && (
                  <>
                    <div className="grid grid-cols-[minmax(0,1fr)_110px] gap-gutter-sm">
                      <Select label="Regla" value={l.tipo} onChange={(e) => limit(i, { tipo: e.target.value as LimitKind })}>
                        {LIMIT_KINDS.map((k) => (
                          <option key={k} value={k}>
                            {KIND_LABEL[k]}
                          </option>
                        ))}
                      </Select>
                      <Input label="Grados" type="number" min={0} max={180} value={l.valor} onChange={(e) => limit(i, { valor: e.target.value })} onBlur={() => touch(`lim${i}`)} />
                    </div>
                    <Input label="Aviso corto (voz)" maxLength={24} value={l.aviso} onChange={(e) => limit(i, { aviso: e.target.value })} onBlur={() => touch(`lim${i}`)} />
                    <Input label="Explicación en pantalla" maxLength={80} value={l.detalle} onChange={(e) => limit(i, { detalle: e.target.value })} />
                    <ErrorText>{err(`lim${i}`)}</ErrorText>
                  </>
                )}
              </fieldset>
            ))}
          </>
        )}
        {d.rules && (
          <Button variant="ghost" small className="self-start" onClick={() => set({ rules: null }, 'rango', 'tempo')}>
            Volver a los valores de partida
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-gutter-sm rounded-lg bg-ink p-3 text-white sm:sticky sm:top-3">
        <RepClock coach={coach} ex={ex}>
          {(now) => (
            <>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-[30px] leading-none">{now.palabra}</span>
                <span className="text-label-sm font-normal tabular-nums opacity-80">
                  {Math.round(coach.poseAngle(coach.guideFigure(ex, now.g, true), ex))}°{now.detalle && ` · ${now.detalle}`}
                </span>
              </div>
              <RepFigure coach={coach} ex={ex} g={now.g} goal />
            </>
          )}
        </RepClock>
        <p className="text-label-sm font-normal opacity-80">Así la verá el paciente: tu recorrido y tu ritmo. Línea naranja: meta.</p>
        <TryOnPhone d={d} rules={r} camera={camera} />
      </div>
    </div>
  );
}

/** QR que abre la página del paciente con lo que está escrito, sin guardar nada. */
function TryOnPhone({ d, rules, camera }: { d: ExerciseDraft; rules: RulesDraft; camera: boolean }) {
  const [qr, setQr] = useState<{ img: string; url: string } | null>(null);
  const valid = rulesValid(rules, camera);
  const q = new URLSearchParams({ modo: camera ? 'camara' : 'guia', ejercicio: d.move, reglas: valid ? encodeRules(draftToRules(rules, camera)) : '' });
  if (Number(d.reps) > 0) q.set('reps', d.reps);
  if (Number(d.sets) > 0) q.set('series', d.sets);
  const path = `/tecnica/index.html?${q}`;
  const current = qr?.url.endsWith(path) ? qr : null; // si cambian las reglas, el código anterior ya no sirve

  async function show() {
    const url = location.origin + path;
    setQr({ url, img: await QRCode.toDataURL(url, { width: 480, margin: 2, errorCorrectionLevel: 'L' }) });
  }

  return current ? (
    <figure className="flex flex-col gap-gutter-sm">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={current.img} alt="Código QR para probar en el celular" className="w-full rounded-control" />
      <figcaption className="text-label-sm font-normal opacity-80">Escanéalo con la cámara de tu celular. No crea el ejercicio ni guarda nada.</figcaption>
    </figure>
  ) : (
    <Button variant="accent" small disabled={!valid} onClick={show}>
      Probar con mi celular
    </Button>
  );
}
