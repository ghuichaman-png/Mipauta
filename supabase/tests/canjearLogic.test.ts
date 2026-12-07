import { describe, expect, it } from 'vitest';
import { deviceEmail, linkIsRedeemable, parseToken, type LinkRow } from '../functions/canjear-qr/logic';

const NOW = new Date('2026-12-10T12:00:00Z');
const TOKEN = 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0U-_'; // 43 chars base64url
const link = (over: Partial<LinkRow> = {}): LinkRow => ({
  id: 'l1',
  patient_id: 'p1',
  expires_at: '2026-12-11T12:00:00Z',
  used_at: null,
  revoked_at: null,
  ...over,
});

describe('linkIsRedeemable', () => {
  it('vigente: true', () => {
    expect(linkIsRedeemable(link(), NOW)).toBe(true);
  });
  it('sin vencimiento: true', () => {
    expect(linkIsRedeemable(link({ expires_at: null }), NOW)).toBe(true);
  });
  it('null, vencido, usado o revocado: false', () => {
    expect(linkIsRedeemable(null, NOW)).toBe(false);
    expect(linkIsRedeemable(link({ expires_at: '2026-12-10T11:59:59Z' }), NOW)).toBe(false);
    expect(linkIsRedeemable(link({ expires_at: '2026-12-10T12:00:00Z' }), NOW)).toBe(false);
    expect(linkIsRedeemable(link({ used_at: '2026-12-09T00:00:00Z' }), NOW)).toBe(false);
    expect(linkIsRedeemable(link({ revoked_at: '2026-12-09T00:00:00Z' }), NOW)).toBe(false);
  });
  it('fecha de vencimiento ilegible: false', () => {
    expect(linkIsRedeemable(link({ expires_at: 'basura' }), NOW)).toBe(false);
  });
});

describe('parseToken', () => {
  it('acepta el token solo', () => {
    expect(parseToken(TOKEN)).toBe(TOKEN);
    expect(parseToken(`  ${TOKEN}\n`)).toBe(TOKEN);
  });
  it('acepta el payload completo del QR', () => {
    expect(parseToken(`kinepulso://vincular?t=${TOKEN}`)).toBe(TOKEN);
    expect(parseToken(`mipauta://vincular?t=${TOKEN}`)).toBe(TOKEN);
  });
  it('rechaza token corto, largo o con caracteres inválidos', () => {
    expect(parseToken('kinepulso://vincular?t=corto')).toBeNull();
    expect(parseToken(TOKEN + 'A')).toBeNull();
    expect(parseToken(TOKEN.slice(1) + '+')).toBeNull();
  });
  it('rechaza otros esquemas, objetos y vacíos', () => {
    expect(parseToken(`javascript:alert(1)//${TOKEN}`)).toBeNull();
    expect(parseToken(`https://vincular?t=${TOKEN}`)).toBeNull();
    expect(parseToken(`kinepulso://otra?t=${TOKEN}`)).toBeNull();
    expect(parseToken(`otra-app://vincular?t=${TOKEN}`)).toBeNull();
    expect(parseToken({ token: TOKEN })).toBeNull();
    expect(parseToken(null)).toBeNull();
    expect(parseToken(undefined)).toBeNull();
    expect(parseToken(42)).toBeNull();
    expect(parseToken('')).toBeNull();
  });
});

describe('deviceEmail', () => {
  it('arma el correo técnico del dispositivo', () => {
    expect(deviceEmail('abc')).toBe('dispositivo-abc@dispositivos.kinepulso.app');
  });
});
