'use client';

import { doseParts, videoThumbnail } from '@app/shared';
import { useState, type ReactNode } from 'react';
import { Icon } from '@/components/ui';
import type { Coach, CoachExercise } from '@/lib/coach';
import { hasCamera, hasFigure, type ExerciseDraft } from '@/lib/exerciseDraft';
import { RepClock, RepFigure } from './RepFigure';

type Tab = 'ej' | 'guia' | 'cam' | 'lista';

/** Cómo verá el paciente lo que se está escribiendo. `file`: vista del archivo elegido o ya subido. */
export function PatientPhone({ d, coach, ex, file }: { d: ExerciseDraft; coach: Coach | null | undefined; ex: CoachExercise | null; file: string | null }) {
  const [picked, setTab] = useState<Tab>('ej');
  const [demo, setDemo] = useState<'fig' | 'vid'>('fig');
  const fig = coach && ex && hasFigure(d) ? { coach, ex } : null;
  const cam = fig && hasCamera(d) ? fig : null;
  const tab = (picked === 'guia' && !fig) || (picked === 'cam' && !cam) ? 'ej' : picked;

  const n = (s: string) => (Number(s) > 0 ? Number(s) : null);
  const dose = doseParts({
    sets: n(d.sets),
    reps: d.tipo === 'reps' ? n(d.reps) : null,
    duration_seconds: d.tipo === 'tiempo' ? n(d.dur) : null,
    hold_seconds: d.tipo === 'reps' ? n(d.pausa) : d.tipo === 'sostener' ? n(d.hold) : null,
  });
  const title = d.title.trim() || 'Sin nombre';
  const steps = d.pasos.map((p) => p.trim()).filter(Boolean);
  const serie = `Serie 1 de ${n(d.sets) ?? 1}`;
  const total = n(d.reps) ?? 10;
  const thumb = d.media === 'image' ? file : d.media === 'video_link' ? videoThumbnail(d.url) : null;
  const TABS: [Tab, string, boolean][] = [['ej', 'Ejercicio', true], ['guia', 'Con figura', !!fig], ['cam', 'Con cámara', !!cam], ['lista', 'Mi rutina', true]];

  const outline = 'rounded-md border-2 border-ink p-3 text-center text-[14px] font-bold';
  const solid = `${outline} bg-ink text-white`;

  let screen: ReactNode;
  if (tab === 'lista') {
    screen = (
      <div className="flex min-h-full flex-col gap-2.5 bg-[#f3f5f9] p-4">
        <p className="text-[13px] font-bold">Mi rutina · Hoy</p>
        <p className="font-display text-[40px] leading-none">3 ejercicios</p>
        {[
          { t: title, s: [dose.big, d.hint.trim()].filter(Boolean).join(' · '), img: thumb, cam: !!cam, soft: false },
          { t: 'Puente de glúteo', s: '3×12', img: null, cam: false, soft: true },
          { t: 'Elongación de isquiotibiales', s: '3×30s', img: null, cam: false, soft: true },
        ].map((r, i) => (
          <div key={i} className={`flex items-center gap-2.5 rounded-lg bg-white p-3 ${r.soft ? 'opacity-55' : ''}`}>
            <span className="h-12 w-16 shrink-0 overflow-hidden rounded-btn-sm bg-ink">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {r.img && <img src={r.img} alt="" className="h-full w-full object-cover" />}
            </span>
            <span className="flex min-w-0 flex-col">
              <b className="text-[15px] leading-tight">{r.t}</b>
              <span className="text-[12px] text-[#5b6581]">{r.s}</span>
            </span>
            {r.cam && <Icon name="photo_camera" size={18} className="ml-auto" />}
          </div>
        ))}
      </div>
    );
  } else if (tab === 'guia' && fig) {
    screen = (
      <div className="flex h-full flex-col gap-2 bg-[#0b1022] p-4 text-center text-white">
        <div className="flex items-center justify-between text-[13px] font-bold">
          <span>← Volver</span>
          <span className="rounded-full bg-signal px-2.5 py-1 text-[11px] text-ink">{serie}</span>
        </div>
        <p className="font-bold">{title}</p>
        <RepClock {...fig}>
          {(now) => (
            <>
              <RepFigure {...fig} g={now.g} className="min-h-0 w-full flex-1" />
              <p className="font-display text-[60px] leading-none">{now.palabra}</p>
              <p className="min-h-5 text-[14px]">{now.detalle}</p>
              <p className="text-[14px]">
                Repetición <b>{((now.rep - 1) % total) + 1}</b> de {total}
              </p>
            </>
          )}
        </RepClock>
      </div>
    );
  } else if (tab === 'cam' && cam) {
    screen = (
      <div className="relative flex h-full flex-col gap-2 bg-[radial-gradient(circle_at_40%_35%,#4a4f5e,#1d2130_70%)] p-4 text-center text-white">
        <div className="flex items-center text-[13px] font-bold">
          <span>← Volver</span>
        </div>
        <RepClock {...cam}>
          {(now) => (
            <>
              <div className="ml-auto flex w-[112px] flex-col items-center rounded-md bg-[#0b1022cc] p-2">
                <RepFigure {...cam} g={now.g} />
                <span className="font-display text-[22px] leading-none">{now.palabra}</span>
                <span className="min-h-4 text-[11px]">{now.detalle}</span>
              </div>
              <RepFigure {...cam} g={now.g} className="min-h-0 w-full flex-1 opacity-60" />
              <p className="text-[13px]">El fantasma va sobre el paciente y marca el ritmo</p>
              <p className="text-[14px]">
                {serie} · {((now.rep - 1) % total) + 1}/{total}
              </p>
            </>
          )}
        </RepClock>
      </div>
    );
  } else {
    const showFig = fig && demo === 'fig' ? fig : null;
    screen = (
      <div className="flex flex-col gap-3 p-4 pb-6">
        <div className="flex items-center justify-between text-[13px] font-bold">
          <span>← Volver</span>
          <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] text-white">Ejercicio 1 de 3</span>
        </div>
        {fig && (
          <div className="flex self-start rounded-full bg-ink p-[3px]">
            {(['fig', 'vid'] as const).map((k) => (
              <button key={k} type="button" aria-pressed={demo === k} onClick={() => setDemo(k)} className={`min-h-8 rounded-full px-3 text-[12px] font-bold ${demo === k ? 'bg-white text-ink' : 'text-white'}`}>
                {k === 'fig' ? 'Así se hace' : 'Video'}
              </button>
            ))}
          </div>
        )}
        <div className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-lg bg-ink text-white">
          {showFig ? (
            <RepClock {...showFig}>
              {(now) => (
                <>
                  <RepFigure {...showFig} g={now.g} className="absolute inset-0 h-full w-full p-2" />
                  <span className="absolute bottom-2 left-3 font-display text-[28px] leading-none">{now.palabra}</span>
                  <span className="absolute bottom-2 right-3 text-[12px]">{now.detalle}</span>
                </>
              )}
            </RepClock>
          ) : file && d.media === 'video_upload' ? (
            <video src={file} muted playsInline loop autoPlay className="h-full w-full object-cover" />
          ) : thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumb} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="text-[13px]">{d.media === 'image' ? 'Sin imagen todavía' : 'Aquí va el video'}</span>
          )}
        </div>
        <div>
          <p className="text-[12px] font-bold">{d.zona || 'Zona'} · Sem. 2 · Lun, Mié, Vie</p>
          <p className="break-words font-display text-[38px] leading-none">{title}</p>
        </div>
        <p className="flex items-end gap-2">
          <span className="font-display text-[64px] leading-[0.9]">{dose.big}</span>
          {dose.small && <span className="pb-2 text-[13px] font-bold">{dose.small}</span>}
        </p>
        {fig && (
          <button type="button" className={solid} onClick={() => setTab('guia')}>
            Hacer con la figura
          </button>
        )}
        {cam && (
          <button type="button" className={outline} onClick={() => setTab('cam')}>
            Hacer con la cámara
          </button>
        )}
        {(steps.length > 0 || d.desc.trim()) && (
          <div className="flex flex-col gap-1.5 border-t-2 border-ink pt-2.5 text-[14px] leading-snug">
            <b>Indicaciones de tu tratante</b>
            {steps.map((s, i) => (
              <p key={i} className="break-words">
                {i + 1}. {s}
              </p>
            ))}
            {d.desc.trim() && <p className="break-words font-semibold">{d.desc.trim()}</p>}
          </div>
        )}
        <p className="text-[12px] font-bold">Detente si el dolor supera 5.</p>
      </div>
    );
  }

  return (
    <aside aria-label="Vista del celular del paciente" className="flex flex-col items-center gap-3 min-[980px]:sticky min-[980px]:top-3">
      <div role="group" aria-label="Pantalla del paciente" className="flex w-[340px] max-w-full rounded-md bg-surface-container p-1">
        {TABS.map(([k, label, on]) => (
          <button
            key={k}
            type="button"
            disabled={!on}
            aria-pressed={tab === k}
            onClick={() => setTab(k)}
            className={`min-h-10 flex-1 rounded-btn-sm px-1 text-label-sm font-semibold disabled:opacity-40 ${tab === k ? 'bg-surface-container-lowest text-on-surface shadow-sm' : 'text-on-surface-variant'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="w-[320px] max-w-full rounded-[38px] bg-ink p-2.5 shadow-lg ring-1 ring-outline-variant">
        <div className="h-[min(620px,calc(100vh-190px))] min-h-[440px] overflow-y-auto rounded-[30px] bg-signal text-ink [scrollbar-width:none]">{screen}</div>
      </div>
      <p className="text-label-sm font-normal text-on-surface-variant">Así lo ve el paciente. Datos de ejemplo.</p>
    </aside>
  );
}
