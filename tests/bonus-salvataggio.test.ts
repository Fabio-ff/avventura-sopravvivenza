import { describe, expect, it } from 'vitest';
import { createCollezione, raccogli } from '../src/bonus/collezione';
import {
  CHIAVE_COLLEZIONE,
  ripristinaCollezione,
  salvaSeCambiata,
  type Archivio,
} from '../src/bonus/salvataggio';
import { ORDINE_TIPI } from '../src/bonus/tipi';

function finto(
  iniziale: Record<string, string> = {},
): Archivio & { dati: Record<string, string>; scritture: number } {
  const a = {
    dati: { ...iniziale },
    scritture: 0,
    getItem: (k: string) => a.dati[k] ?? null,
    setItem: (k: string, v: string) => {
      a.dati[k] = v;
      a.scritture++;
    },
  };
  return a;
}

describe('salvataggio della collezione', () => {
  it('salva a ogni cambio e non riscrive se nulla cambia', () => {
    const a = finto();
    const c = createCollezione();
    const ultima = new Array<number>(ORDINE_TIPI.length).fill(0);
    expect(salvaSeCambiata(a, c, ultima)).toBe(false);
    raccogli(c, 'volo');
    expect(salvaSeCambiata(a, c, ultima)).toBe(true);
    expect(salvaSeCambiata(a, c, ultima)).toBe(false);
    expect(a.scritture).toBe(1);
    expect(JSON.parse(a.dati[CHIAVE_COLLEZIONE]!)).toMatchObject({ volo: 1, turbo: 0 });
  });

  it('rilegge la conta e sceglie il primo tipo che si ha; il potere attivo non si salva', () => {
    const a = finto();
    const c1 = createCollezione();
    raccogli(c1, 'mappa');
    raccogli(c1, 'mappa');
    raccogli(c1, 'turbo');
    c1.attivo = { tipo: 'volo', resta: 10, durata: 60 };
    salvaSeCambiata(a, c1, new Array<number>(6).fill(0));
    const c2 = createCollezione();
    ripristinaCollezione(c2, a);
    expect(c2.conta).toEqual(c1.conta);
    expect(c2.scelto).toBe('turbo');
    expect(c2.attivo).toBeNull();
  });

  it('senza archivio o con dati rovinati non fa nulla e non lancia', () => {
    const c = createCollezione();
    ripristinaCollezione(c, null);
    expect(c.scelto).toBeNull();
    for (const brutto of ['non json', '[1,2]', '{"turbo":-3,"volo":"x"}', 'null']) {
      const d = createCollezione();
      ripristinaCollezione(d, finto({ [CHIAVE_COLLEZIONE]: brutto }));
      expect(Object.values(d.conta).every((n) => n === 0)).toBe(true);
    }
    const guasto: Archivio = {
      getItem: () => {
        throw new Error('negato');
      },
      setItem: () => {
        throw new Error('negato');
      },
    };
    expect(() => ripristinaCollezione(createCollezione(), guasto)).not.toThrow();
    expect(() => salvaSeCambiata(guasto, c, new Array<number>(6).fill(5))).not.toThrow();
  });
});
