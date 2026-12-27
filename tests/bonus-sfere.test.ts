import { describe, expect, it } from 'vitest';
import { raccogliLungo, tickSfere, type Sfera } from '../src/bonus/sfere';
import { RICOMPARSA } from '../src/bonus/tipi';

const sfera = (x: number, y = 1, z = 0): Sfera => ({ x, y, z, tipo: 'turbo', attesa: 0 });

describe('raccogliLungo', () => {
  it('un segmento di 3 m a 0,5 m dalla sfera la prende', () => {
    const s = sfera(1.5, 1, 0.5);
    const out: Sfera[] = [];
    expect(raccogliLungo([s], { x: 0, y: 0, z: 0 }, { x: 3, y: 0, z: 0 }, out)).toBe(1);
    expect(out[0]).toBe(s);
    expect(s.attesa).toBe(RICOMPARSA);
  });

  it('a 0,8 m non la prende', () => {
    const s = sfera(1.5, 1, 0.8);
    expect(raccogliLungo([s], { x: 0, y: 0, z: 0 }, { x: 3, y: 0, z: 0 }, [])).toBe(0);
    expect(s.attesa).toBe(0);
  });

  it('prende anche con un passo veloce che salta la sfera', () => {
    const s = sfera(5, 1, 0);
    expect(raccogliLungo([s], { x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, [])).toBe(1);
  });

  it('fermo (da = a) dentro il raggio prende', () => {
    const s = sfera(0.4, 1, 0);
    expect(raccogliLungo([s], { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, [])).toBe(1);
  });

  it('troppo in alto o troppo in basso non la prende', () => {
    const alta = sfera(0, 2.5, 0);
    const bassa = sfera(0, -1, 0);
    expect(raccogliLungo([alta, bassa], { x: 0, y: 0, z: 0 }, { x: 0.1, y: 0, z: 0 }, [])).toBe(0);
  });

  it('con il volo il segmento sale: la sfera in alto si prende lungo il percorso', () => {
    const s = sfera(0, 6, 0);
    expect(raccogliLungo([s], { x: 0, y: 0, z: 0 }, { x: 0, y: 8, z: 0 }, [])).toBe(1);
  });

  it('una sfera già presa non si riprende', () => {
    const s = sfera(0, 1, 0);
    const out: Sfera[] = [];
    expect(raccogliLungo([s], { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, out)).toBe(1);
    expect(raccogliLungo([s], { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, out)).toBe(0);
  });
});

describe('tickSfere', () => {
  it('ricompare dopo 90 s se il giocatore è lontano', () => {
    const s = sfera(0, 1, 0);
    s.attesa = RICOMPARSA;
    const lontano = { x: 10, y: 0, z: 0 };
    tickSfere([s], 89, lontano);
    expect(s.attesa).toBeGreaterThan(0);
    tickSfere([s], 1.5, lontano);
    expect(s.attesa).toBe(0);
  });

  it('aspetta che il giocatore si allontani oltre 2 m', () => {
    const s = sfera(0, 1, 0);
    s.attesa = RICOMPARSA;
    tickSfere([s], 100, { x: 1, y: 0, z: 0 });
    expect(s.attesa).toBeGreaterThan(0);
    tickSfere([s], 0.1, { x: 1.9, y: 0, z: 0 });
    expect(s.attesa).toBeGreaterThan(0);
    tickSfere([s], 0.1, { x: 2.1, y: 0, z: 0 });
    expect(s.attesa).toBe(0);
  });
});
