import { describe, expect, it } from 'vitest';
import { nextInSession, pendingToday } from './sesion';

const HOY = '2026-12-31';
const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
const reg = (id: string, status: 'hecho' | 'no_pude' = 'hecho', session_date = HOY) => ({ plan_item_id: id, session_date, status });

describe('nextInSession', () => {
  it('sin nada registrado parte por el primero de la lista', () => {
    expect(nextInSession(items, [], HOY)?.id).toBe('a');
  });

  it('al cerrar uno sigue con el que viene, aunque su registro aún no esté en la lista', () => {
    expect(nextInSession(items, [reg('a')], HOY, 'a')?.id).toBe('b');
    expect(nextInSession(items, [], HOY, 'a')?.id).toBe('b');
  });

  it('salta los hechos y los "no pude"', () => {
    expect(nextInSession(items, [reg('b')], HOY, 'a')?.id).toBe('c');
    expect(nextInSession(items, [reg('b', 'no_pude')], HOY, 'a')?.id).toBe('c');
  });

  it('en el último ejercicio no queda siguiente', () => {
    expect(nextInSession(items, [reg('a'), reg('b', 'no_pude')], HOY, 'c')).toBeNull();
  });

  it('sin pendientes, o sin ejercicios hoy, devuelve null', () => {
    expect(nextInSession(items, [reg('a'), reg('b'), reg('c')], HOY)).toBeNull();
    expect(nextInSession([], [], HOY)).toBeNull();
  });

  it('un registro de otro día no cuenta', () => {
    expect(nextInSession(items, [reg('a', 'hecho', '2026-12-30')], HOY)?.id).toBe('a');
  });
});

it('pendingToday conserva el orden de la lista', () => {
  expect(pendingToday(items, [reg('b')], HOY).map((i) => i.id)).toEqual(['a', 'c']);
});
