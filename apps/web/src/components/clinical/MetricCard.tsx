import type { ReactNode } from 'react';
import { Card, Icon } from '@/components/ui';

interface Props {
  label: string;
  value: string;
  caption?: string;
  icon: string;
  footer?: ReactNode;
}

/** Tarjeta de métrica: cifra grande en Fira Code (tabular-nums vía .font-mono). */
export function MetricCard({ label, value, caption, icon, footer }: Props) {
  return (
    <Card className="flex flex-col gap-gutter-sm p-gutter-md">
      <div className="flex items-center justify-between gap-gutter-sm text-on-surface-variant">
        <span className="text-label-md">{label}</span>
        <Icon name={icon} size={18} />
      </div>
      <span className="font-mono text-display-lg text-on-surface">{value}</span>
      {caption && <span className="font-mono text-mono-md text-on-surface-variant">{caption}</span>}
      {footer}
    </Card>
  );
}
