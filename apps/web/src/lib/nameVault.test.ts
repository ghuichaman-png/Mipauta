import { describe, expect, it } from 'vitest';
import { createVault, decryptName, encryptName, nameError, openVault, rewrapVault, searchable } from './nameVault';

const A = '10000000-0000-0000-0000-00000000000a';
const B = '10000000-0000-0000-0000-00000000000b';

describe('nameVault', () => {
  it('abre los nombres en otro equipo con la misma contraseña y con ninguna otra', async () => {
    const { key, record } = await createVault('contraseña-larga');
    const sealed = await encryptName(key, A, 'Óscar M.');
    const other = await openVault(record, 'contraseña-larga');
    expect(await decryptName(other!, A, sealed)).toBe('Óscar M.');
    expect(await openVault(record, 'contraseña-larga2')).toBeNull();
  });

  it('lo que va a la base no contiene el nombre ni revela su largo, y cambia cada vez', async () => {
    const { key, record } = await createVault('clave-de-prueba');
    const one = await encryptName(key, A, 'Ana');
    const two = await encryptName(key, A, 'Ana');
    const long = await encryptName(key, A, 'Maximiliano Bernardo de la V.');
    expect(atob(one)).not.toContain('Ana');
    expect(JSON.stringify(record)).not.toContain('clave-de-prueba');
    expect(one).not.toBe(two);
    expect(one).toHaveLength(long.length);
    expect(one.length).toBeLessThanOrEqual(400); // tope de la columna
    expect(record.wrapped_key.length).toBeGreaterThanOrEqual(60);
  });

  it('un nombre copiado a otra ficha, o con la llave de otra persona, no se abre', async () => {
    const mine = await createVault('clave-uno-larga');
    const theirs = await createVault('clave-uno-larga');
    const sealed = await encryptName(mine.key, A, 'Rosa T.');
    expect(await decryptName(mine.key, B, sealed)).toBeNull();
    expect(await decryptName(theirs.key, A, sealed)).toBeNull();
  });

  it('al cambiar la contraseña se conservan los nombres si se sabe la anterior', async () => {
    const { key, record } = await createVault('clave-antigua');
    const sealed = await encryptName(key, A, 'Luis P.');
    expect(await rewrapVault(record, 'equivocada', 'clave-nueva')).toBeNull();
    const next = await rewrapVault(record, 'clave-antigua', 'clave-nueva');
    expect(await decryptName((await openVault(next!.record, 'clave-nueva'))!, A, sealed)).toBe('Luis P.');
    expect(await openVault(next!.record, 'clave-antigua')).toBeNull();
  });

  it('la llave que queda en el navegador no se puede exportar', async () => {
    const { key } = await createVault('clave-de-prueba');
    await expect(crypto.subtle.exportKey('raw', key)).rejects.toThrow();
  });

  it('valida y busca', () => {
    expect(nameError('Oscar M.')).toBeNull();
    expect(nameError('')).toBeNull();
    for (const bad of ['12.345.678-9', 'a@b.cl', 'x'.repeat(31)]) expect(nameError(bad)).toBeTruthy();
    expect(searchable(' Óscar Ñ')).toBe('oscar n');
  });
});
