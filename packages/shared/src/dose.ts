import { formatDose } from './week';

type DoseInput = {
  sets?: number | null;
  reps?: number | null;
  duration_seconds?: number | null;
  hold_seconds?: number | null;
};

/** Dosis para cifras grandes: "3×10", "3×30s"; la pausa va aparte ("45 s de pausa"). */
export function doseParts(i: DoseInput): { big: string; small: string | null } {
  const unit = i.reps
    ? `${i.reps}`
    : i.duration_seconds
      ? `${i.duration_seconds}s`
      : i.hold_seconds
        ? `${i.hold_seconds}s` // isométrico: lo que se sostiene es la serie
        : null;
  let big: string;
  if (i.sets && unit) big = `${i.sets}×${unit}`;
  else if (i.sets) big = `${i.sets} ${i.sets === 1 ? 'serie' : 'series'}`;
  else if (i.reps) big = `${i.reps} reps`;
  else if (i.duration_seconds) big = `${i.duration_seconds}s`;
  else big = i.hold_seconds ? `${i.hold_seconds}s` : formatDose(i);
  const small = i.hold_seconds && (i.reps || i.duration_seconds) ? `${i.hold_seconds} s de pausa` : null;
  return { big, small };
}
