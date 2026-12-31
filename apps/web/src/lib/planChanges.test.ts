import { describe, expect, it } from 'vitest';
import { checkNextPhase, checkPlanDates, decideEdit, decideRemove, earliestEnd, earliestNextStart, type ItemState } from './planChanges';

const TODAY = '2026-12-16';
const item = (over: Partial<ItemState> = {}): ItemState => ({
  planStart: '2026-12-01',
  planEnd: '2026-12-31',
  activeFrom: null,
  activeUntil: null,
  hasCompletions: true,
  hasCompletionToday: false,
  ...over,
});

describe('decideEdit', () => {
  it('ítem con historia: versión nueva desde hoy', () => {
    expect(decideEdit(item(), TODAY, true)).toEqual({ kind: 'version', from: '2026-12-16' });
  });
  it('si ya lo registró hoy, el cambio vale desde mañana', () => {
    expect(decideEdit(item({ hasCompletionToday: true }), TODAY, true)).toEqual({ kind: 'version', from: '2026-12-17' });
  });
  it('días pasados sin registros también son historia (sesiones omitidas): versión', () => {
    expect(decideEdit(item({ hasCompletions: false }), TODAY, true).kind).toBe('version');
  });
  it('solo cambian las notas: se edita tal cual', () => {
    expect(decideEdit(item(), TODAY, false)).toEqual({ kind: 'in_place' });
  });
  it('pauta futura o ítem que empieza hoy sin registros: tal cual', () => {
    expect(decideEdit(item({ planStart: '2026-12-20', hasCompletions: false }), TODAY, true)).toEqual({ kind: 'in_place' });
    expect(decideEdit(item({ activeFrom: TODAY, hasCompletions: false }), TODAY, true)).toEqual({ kind: 'in_place' });
  });
  it('pauta terminada o ítem terminado: bloqueado', () => {
    expect(decideEdit(item({ planEnd: '2026-12-15' }), TODAY, true).kind).toBe('blocked');
    expect(decideEdit(item({ activeUntil: '2026-12-10' }), TODAY, true).kind).toBe('blocked');
  });
  it('registrado hoy y la pauta termina hoy: no alcanza a aplicarse', () => {
    expect(decideEdit(item({ planEnd: TODAY, hasCompletionToday: true }), TODAY, true).kind).toBe('blocked');
  });
});

describe('decideRemove', () => {
  it('sin registros y sin empezar: se borra', () => {
    expect(decideRemove(item({ hasCompletions: false, activeFrom: '2026-12-18' }), TODAY)).toEqual({ kind: 'delete' });
  });
  it('con historia: termina ayer', () => {
    expect(decideRemove(item(), TODAY)).toEqual({ kind: 'end', until: '2026-12-15' });
  });
  it('registrado hoy: termina hoy, para que el registro de hoy siga contando', () => {
    expect(decideRemove(item({ hasCompletionToday: true }), TODAY)).toEqual({ kind: 'end', until: TODAY });
  });
  it('pauta terminada: bloqueado', () => {
    expect(decideRemove(item({ planEnd: '2026-12-01' }), TODAY).kind).toBe('blocked');
  });
});

describe('checkPlanDates', () => {
  const plan = { id: 'p', start: '2026-12-01', end: '2026-12-31' };
  const base = { plan, start: plan.start, end: plan.end, lastCompletion: '2026-12-14', others: [] };

  it('alargar una pauta vigente: ok', () => {
    expect(checkPlanDates({ ...base, end: '2027-01-15' }, TODAY)).toEqual({});
  });
  it('terminar ayer: ok; antes de ayer: no (cambiaría semanas pasadas)', () => {
    expect(checkPlanDates({ ...base, end: '2026-12-15' }, TODAY)).toEqual({});
    expect(checkPlanDates({ ...base, end: '2026-12-10' }, TODAY).end_date).toBeDefined();
  });
  it('no puede terminar antes del último registro', () => {
    expect(checkPlanDates({ ...base, lastCompletion: TODAY, end: '2026-12-15' }, TODAY).end_date).toMatch(/registros/);
  });
  it('inicio fijo si ya empezó; editable si es futura', () => {
    expect(checkPlanDates({ ...base, start: '2026-12-02' }, TODAY).start_date).toBeDefined();
    const future = { id: 'f', start: '2026-12-20', end: '2027-01-10' };
    expect(checkPlanDates({ plan: future, start: '2026-12-22', end: '2027-01-10', lastCompletion: null, others: [] }, TODAY)).toEqual({});
  });
  it('no se cruza con otra pauta', () => {
    expect(checkPlanDates({ ...base, end: '2027-01-15', others: [{ start: '2027-01-10', end: '2027-02-01' }] }, TODAY).end_date).toMatch(/cruza/);
  });
  it('pauta terminada: no se cambia', () => {
    expect(checkPlanDates({ ...base, plan: { ...plan, end: '2026-12-10' }, end: '2026-12-20' }, TODAY)._form).toBeDefined();
  });
  it('earliestEnd: ayer, o el último registro si es hoy', () => {
    expect(earliestEnd(plan, '2026-12-14', TODAY)).toBe('2026-12-15');
    expect(earliestEnd(plan, TODAY, TODAY)).toBe(TODAY);
    expect(earliestEnd({ start: TODAY }, null, TODAY)).toBe(TODAY);
  });
});


describe('siguiente fase', () => {
  const current = { id: 'cur', start: '2026-12-01', end: '2026-12-31', lastCompletion: '2026-12-15' };

  it('empieza hoy y la vigente termina ayer', () => {
    expect(checkNextPhase([current], TODAY, '2027-01-12', TODAY)).toEqual({ ok: true, shorten: { planId: 'cur', newEnd: '2026-12-15' } });
    expect(earliestNextStart([current], TODAY)).toBe(TODAY);
  });
  it('si ya registró hoy, empieza mañana', () => {
    const today = { ...current, lastCompletion: TODAY };
    expect(earliestNextStart([today], TODAY)).toBe('2026-12-17');
    const r = checkNextPhase([today], TODAY, '2027-01-12', TODAY);
    expect(r.ok).toBe(false);
    expect(checkNextPhase([today], '2026-12-17', '2027-01-12', TODAY)).toEqual({ ok: true, shorten: { planId: 'cur', newEnd: TODAY } });
  });
  it('después del término de la vigente: no acorta nada', () => {
    expect(checkNextPhase([current], '2027-01-01', '2027-01-28', TODAY)).toEqual({ ok: true, shorten: null });
  });
  it('no encima de una pauta ya programada ni antes de hoy', () => {
    const future = { id: 'fut', start: '2027-01-05', end: '2027-01-30', lastCompletion: null };
    expect(checkNextPhase([current, future], '2027-01-01', '2027-01-28', TODAY).ok).toBe(false);
    expect(checkNextPhase([current], '2026-12-10', '2027-01-28', TODAY).ok).toBe(false);
  });
  it('sin pauta vigente: desde hoy', () => {
    expect(earliestNextStart([{ ...current, end: '2026-12-10' }], TODAY)).toBe(TODAY);
  });
});
