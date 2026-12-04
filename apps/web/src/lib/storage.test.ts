import { describe, expect, it } from 'vitest';
import { MAX_MEDIA_BYTES, storagePathFor } from './storage';

const ID = '3f2b8c1e-5a4d-4e6f-8a9b-0c1d2e3f4a5b';

describe('storagePathFor', () => {
  it('construye exercises/{id}/{uuid}.{ext} según el tipo', () => {
    const cases: [string, string][] = [
      ['video/mp4', 'mp4'],
      ['video/webm', 'webm'],
      ['image/jpeg', 'jpg'],
      ['image/png', 'png'],
      ['image/webp', 'webp'],
    ];
    for (const [mime, ext] of cases) {
      const r = storagePathFor(ID, 'archivo.bin', mime, 1024);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.path).toMatch(new RegExp(`^exercises/${ID}/[0-9a-f-]{36}\.${ext}$`));
    }
  });
  it('rutas distintas en cada llamada', () => {
    const a = storagePathFor(ID, 'a.mp4', 'video/mp4', 10);
    const b = storagePathFor(ID, 'a.mp4', 'video/mp4', 10);
    expect(a.ok && b.ok && a.path !== b.path).toBe(true);
  });
  it('rechaza tipos no permitidos', () => {
    for (const mime of ['application/pdf', 'image/gif', 'video/quicktime', 'text/html', '']) {
      expect(storagePathFor(ID, 'x', mime, 10).ok, mime).toBe(false);
    }
  });
  it('rechaza archivos de más de 50 MB o vacíos', () => {
    expect(MAX_MEDIA_BYTES).toBe(50 * 1024 * 1024);
    expect(storagePathFor(ID, 'x.mp4', 'video/mp4', MAX_MEDIA_BYTES).ok).toBe(true);
    expect(storagePathFor(ID, 'x.mp4', 'video/mp4', MAX_MEDIA_BYTES + 1).ok).toBe(false);
    expect(storagePathFor(ID, 'x.mp4', 'video/mp4', 0).ok).toBe(false);
  });
  it('rechaza id que no es uuid (evita rutas arbitrarias)', () => {
    expect(storagePathFor('../x', 'x.mp4', 'video/mp4', 10).ok).toBe(false);
  });
});
