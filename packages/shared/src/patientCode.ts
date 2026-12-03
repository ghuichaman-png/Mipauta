const PATTERN = /^TRX-\d{4}$/;

/** 142 -> 'TRX-0142' */
export function formatPatientCode(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 9999) {
    throw new Error(`Número de paciente fuera de rango (0-9999): ${n}`);
  }
  return `TRX-${String(n).padStart(4, '0')}`;
}

export function isValidPatientCode(code: string): boolean {
  return PATTERN.test(code);
}
