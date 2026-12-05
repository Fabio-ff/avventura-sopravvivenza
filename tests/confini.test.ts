import { describe, expect, it } from 'vitest';
import { celleSenzaRitorno } from '../src/world/raggiungibile';
import { rettangoliSuolo } from '../src/world/esterno';
import { box, type Solid } from '../src/world/solids';
import type { Rettangolo } from '../src/world/vegetazione';

describe('celleSenzaRitorno su mondi minuscoli', () => {
  const LIMITI: Rettangolo = { minX: 0, maxX: 8, minZ: 0, maxZ: 8 };
  const PARTENZA = { x: 1, y: 0, z: 1 };
  /** Prato a quota 0 con una buca quadrata di mezzo metro, profonda `fondo`. */
  const conBuca = (fondo: number): Solid[] => {
    const buca: Rettangolo = { minX: 4, maxX: 4.5, minZ: 4, maxZ: 4.5 };
    const prato = rettangoliSuolo(LIMITI, [buca]).map((r, i) =>
      box(i, 'fisso', { x: r.minX, y: -1, z: r.minZ }, { x: r.maxX, y: 0, z: r.maxZ }),
    );
    const letto = box(
      99,
      'fisso',
      { x: buca.minX, y: -fondo - 1, z: buca.minZ },
      { x: buca.maxX, y: -fondo, z: buca.maxZ },
    );
    return [...prato, letto];
  };

  it('una buca profonda 1,5 m è una cella senza ritorno', () => {
    expect(celleSenzaRitorno(conBuca(1.5), LIMITI, PARTENZA, 1.0)).toEqual([{ x: 4.25, z: 4.25 }]);
  });

  it('una buca da 0,8 m non lo è', () => {
    expect(celleSenzaRitorno(conBuca(0.8), LIMITI, PARTENZA, 1.0)).toEqual([]);
  });

  it('una piattaforma alta 3 m non si raggiunge, quindi nessuna cella', () => {
    const prato = box(0, 'fisso', { x: 0, y: -1, z: 0 }, { x: 8, y: 0, z: 8 });
    const piattaforma = box(1, 'fisso', { x: 4, y: 0, z: 4 }, { x: 6, y: 3, z: 6 });
    expect(celleSenzaRitorno([prato, piattaforma], LIMITI, PARTENZA, 1.0)).toEqual([]);
  });
});
