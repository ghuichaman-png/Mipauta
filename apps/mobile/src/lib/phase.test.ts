import { describe, expect, it } from 'vitest';
import { decidePhase } from './phase';

describe('decidePhase', () => {
  it('sin vincular: vincular, aunque queden restos de PIN o elección', () => {
    expect(decidePhase({ linked: false, hasPin: false, optedOut: false })).toBe('unlinked');
    expect(decidePhase({ linked: false, hasPin: true, optedOut: true })).toBe('unlinked');
  });

  it('con PIN: pide desbloquear, aunque antes haya elegido "Ahora no"', () => {
    expect(decidePhase({ linked: true, hasPin: true, optedOut: false })).toBe('locked');
    expect(decidePhase({ linked: true, hasPin: true, optedOut: true })).toBe('locked');
  });

  it('sin PIN y con "Ahora no": entra directo', () => {
    expect(decidePhase({ linked: true, hasPin: false, optedOut: true })).toBe('ready');
  });

  it('sin PIN y sin haber elegido: ofrece crear uno', () => {
    expect(decidePhase({ linked: true, hasPin: false, optedOut: false })).toBe('needPin');
  });
});
