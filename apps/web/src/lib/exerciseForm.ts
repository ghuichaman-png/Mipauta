function text(fd: FormData, key: string): string | undefined {
  const v = fd.get(key);
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  return t === '' ? undefined : t;
}

function num(fd: FormData, key: string): number | undefined {
  const t = text(fd, key);
  return t === undefined ? undefined : Number(t);
}

/** FormData del formulario de ejercicio -> objeto para `exerciseInput` (que valida). */
export function parseExerciseForm(fd: FormData): unknown {
  const instructions = (text(fd, 'instructions') ?? '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  return {
    title: text(fd, 'title'),
    description: text(fd, 'description'),
    body_region: text(fd, 'body_region'),
    phase_label: text(fd, 'phase_label'),
    default_sets: num(fd, 'default_sets'),
    default_reps: num(fd, 'default_reps'),
    hold_seconds: num(fd, 'hold_seconds'),
    execution_hint: text(fd, 'execution_hint'),
    instructions: instructions.length ? instructions : undefined,
    media_type: text(fd, 'media_type'),
    media_url: text(fd, 'media_url'),
    camera_key: text(fd, 'camera_key'),
  };
}
