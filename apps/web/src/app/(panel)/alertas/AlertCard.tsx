'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { Badge, Button, buttonClasses, Card, Icon, type BadgeTone } from '@/components/ui';
import { markAlertReviewed } from './actions';

export interface AlertCardData {
  key: string;
  kind: 'dolor' | 'sin_registro';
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
}

export function AlertCard({ alert }: { alert: AlertCardData }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function review() {
    setError(null);
    startTransition(async () => {
      const r = await markAlertReviewed(alert.patientId, alert.key);
      if (!r.ok) setError(r.error);
    });
  }

  return (
    <Card className="flex flex-col gap-gutter-md">
      <div className="flex flex-wrap items-start justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-md">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-container text-on-surface-variant">
            <Icon name="person" />
          </span>
          <div className="flex flex-col">
            <span className="font-mono text-mono-md text-on-surface">{alert.code}</span>
            <span className="text-body-md text-on-surface-variant">
              {alert.condition}
              {alert.week && <> · Semana <span className="font-mono">{alert.week}</span></>} · <span className="font-mono">{alert.when}</span>
            </span>
          </div>
        </div>
        <Badge tone={alert.badge.tone}>{alert.badge.label}</Badge>
      </div>

      {alert.kind === 'dolor' && (
        <div className="flex flex-col gap-gutter-xs rounded-control bg-surface-container-low p-gutter-md">
          {alert.exercise && <span className="text-label-lg text-on-surface">{alert.exercise}</span>}
          {alert.sensations.length > 0 && <span className="text-body-md text-on-surface-variant">{alert.sensations.join(' · ')}</span>}
          {alert.note && <p className="text-body-md italic text-on-surface-variant">«{alert.note}»</p>}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-gutter-sm">
        <Link href={`/pacientes/${alert.patientId}`} className={buttonClasses('secondary', true)}>
          Abrir ficha
        </Link>
        {alert.kind === 'dolor' && (
          <Link href={`/pacientes/${alert.patientId}#pauta`} className={buttonClasses('ghost', true)}>
            Ajustar carga
          </Link>
        )}
        {alert.reviewed ? (
          <Badge tone="neutral">Revisada</Badge>
        ) : (
          <Button small variant="ghost" icon="done_all" disabled={pending} onClick={review}>
            {pending ? 'Guardando…' : 'Marcar revisada'}
          </Button>
        )}
        {error && (
          <span role="alert" className="text-label-sm text-error">
            {error}
          </span>
        )}
      </div>
    </Card>
  );
}
