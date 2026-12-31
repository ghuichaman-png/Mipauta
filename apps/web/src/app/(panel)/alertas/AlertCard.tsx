'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { PatientName } from '@/components/names/PatientName';
import { Badge, Button, buttonClasses, Card, Chip, Textarea, type BadgeTone } from '@/components/ui';
import { markAlertReviewed, type ReviewAction } from './actions';

const ACTIONS: { value: ReviewAction; label: string }[] = [
  { value: 'contacto', label: 'Lo contacté' },
  { value: 'ajuste_pauta', label: 'Ajusté la pauta' },
  { value: 'control', label: 'Lo veo en el próximo control' },
  { value: 'sin_accion', label: 'No requiere acción' },
];
const ACTION_LABEL = new Map(ACTIONS.map((a) => [a.value as string, a.label]));

export interface AlertCardData {
  key: string;
  kind: 'dolor' | 'dolor_alza' | 'sin_registro' | 'adherencia_baja';
  patientId: string;
  code: string;
  condition: string;
  week: number | null;
  when: string;
  badge: { tone: BadgeTone; label: string };
  exercise: string | null;
  sensations: string[];
  note: string | null;
  reviewed: boolean;
  /** Qué se hizo, si ya se revisó. */
  review?: { action: string | null; note: string | null } | null;
}

export function AlertCard({ alert }: { alert: AlertCardData }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<ReviewAction | null>(null);
  const [note, setNote] = useState('');

  function review() {
    if (!action) {
      setError('Elige qué hiciste.');
      return;
    }
    setError(null);
    startTransition(async () => {
      const r = await markAlertReviewed(alert.patientId, alert.key, action, note.trim() || null);
      if (!r.ok) setError(r.error);
    });
  }

  return (
    <Card className={`flex flex-col gap-gutter-md ${alert.reviewed ? '' : alert.kind === 'dolor' ? 'shadow-[inset_5px_0_0_var(--color-error)]' : 'shadow-[inset_5px_0_0_var(--color-warning)]'}`}>
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-md">
          <div className="flex flex-col">
            <PatientName id={alert.patientId} code={alert.code} className="font-display text-[34px] leading-none text-on-surface" />
            <span className="text-body-md text-on-surface-variant">
              {alert.condition}
              {alert.week && <> · Semana <span className="font-mono">{alert.week}</span></>} · <span className="font-mono">{alert.when}</span>
            </span>
          </div>
        </div>
        <Badge tone={alert.badge.tone}>{alert.badge.label}</Badge>
      </div>

      {alert.kind === 'dolor' && (
        <div className="flex flex-col gap-gutter-xs rounded-btn-sm bg-surface-container-low p-gutter-md">
          {alert.exercise && <span className="text-label-lg text-on-surface">{alert.exercise}</span>}
          {alert.sensations.length > 0 && <span className="text-body-md text-on-surface-variant">{alert.sensations.join(' · ')}</span>}
          {alert.note && <p className="text-body-md italic text-on-surface-variant">«{alert.note}»</p>}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-gutter-sm">
        <Link href={`/pacientes/${alert.patientId}`} className={buttonClasses('secondary', true)}>
          Abrir ficha
        </Link>
        {(alert.kind === 'dolor' || alert.kind === 'dolor_alza') && (
          <Link href={`/pacientes/${alert.patientId}#pauta`} className={buttonClasses('ghost', true)}>
            Ajustar carga
          </Link>
        )}
        {alert.reviewed ? (
          <Badge tone="neutral">
            {alert.review?.action ? `Revisada · ${ACTION_LABEL.get(alert.review.action) ?? 'Revisada'}` : 'Revisada'}
          </Badge>
        ) : (
          !open && (
            <Button small variant="ghost" icon="done_all" onClick={() => setOpen(true)}>
              Marcar revisada
            </Button>
          )
        )}
        {error && !open && (
          <span role="alert" className="text-label-sm text-error-ink">
            {error}
          </span>
        )}
      </div>

      {alert.reviewed && alert.review?.note && <p className="text-body-md italic text-on-surface-variant">Nota: {alert.review.note}</p>}

      {!alert.reviewed && open && (
        <div className="flex flex-col gap-gutter-sm rounded-btn-sm bg-surface-container-low p-gutter-md">
          <span className="text-label-lg text-on-surface">¿Qué hiciste?</span>
          <div className="flex flex-wrap gap-gutter-sm">
            {ACTIONS.map((a) => (
              <Chip key={a.value} selected={action === a.value} onClick={() => setAction(a.value)}>
                {a.label}
              </Chip>
            ))}
          </div>
          <Textarea
            label="Nota (opcional)"
            rows={2}
            maxLength={280}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            hint="Se ve en esta bandeja, en «Ver revisadas». No escribas nombres ni datos personales."
          />
          {error && (
            <span role="alert" className="text-label-sm text-error-ink">
              {error}
            </span>
          )}
          <div className="flex gap-gutter-sm">
            <Button small disabled={pending} onClick={review}>
              {pending ? 'Guardando…' : 'Guardar revisión'}
            </Button>
            <Button small variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
