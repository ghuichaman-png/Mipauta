import type { AdherenceLevel } from '@app/shared';
import { Badge, type BadgeTone } from '@/components/ui';

const LEVELS: Record<Exclude<AdherenceLevel, null>, { tone: BadgeTone; label: string }> = {
  optima: { tone: 'success', label: 'Adherencia óptima' },
  media: { tone: 'warning', label: 'Adherencia media' },
  baja: { tone: 'error', label: 'Adherencia baja' },
};

export function AdherenceBadge({ level }: { level: AdherenceLevel }) {
  if (!level) return <Badge tone="neutral">Sin sesiones</Badge>;
  const l = LEVELS[level];
  return <Badge tone={l.tone}>{l.label}</Badge>;
}
