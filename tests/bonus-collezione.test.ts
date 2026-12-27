import { describe, expect, it } from 'vitest';
import {
  createCollezione,
  interrompi,
  raccogli,
  scegli,
  scegliTipo,
  tickCollezione,
  usa,
} from '../src/bonus/collezione';
import { DURATE } from '../src/bonus/tipi';

const sempre = (v: number) => () => v;

describe('collezione', () => {
  it('la prima raccolta sceglie quel tipo, le altre no', () => {
    const c = createCollezione();
    raccogli(c, 'mappa');
    raccogli(c, 'turbo');
    raccogli(c, 'mappa');
    expect(c.conta.mappa).toBe(2);
    expect(c.conta.turbo).toBe(1);
    expect(c.scelto).toBe('mappa');
  });

  it('scegli salta i tipi con conta 0, in avanti e indietro, con giro', () => {
    const c = createCollezione();
    raccogli(c, 'turbo');
    raccogli(c, 'mappa');
    raccogli(c, 'volo');
    expect(c.scelto).toBe('turbo');
    scegli(c, 1);
    expect(c.scelto).toBe('mappa');
    scegli(c, 1);
    expect(c.scelto).toBe('volo');
    scegli(c, 1);
    expect(c.scelto).toBe('turbo');
    scegli(c, -1);
    expect(c.scelto).toBe('volo');
  });

  it('scegliTipo ignora i tipi che non si hanno', () => {
    const c = createCollezione();
    raccogli(c, 'turbo');
    raccogli(c, 'volo');
    scegliTipo(c, 'salto');
    expect(c.scelto).toBe('turbo');
    scegliTipo(c, 'volo');
    expect(c.scelto).toBe('volo');
  });

  it('usa a vuoto non fa nulla', () => {
    const c = createCollezione();
    expect(usa(c, sempre(0))).toEqual({ esito: 'vuoto' });
    expect(c.attivo).toBeNull();
  });

  it('usa attiva il potere e consuma un bonus; la scelta passa al successivo', () => {
    const c = createCollezione();
    raccogli(c, 'turbo');
    raccogli(c, 'volo');
    expect(usa(c, sempre(0))).toEqual({ esito: 'attivato', tipo: 'turbo', daSorpresa: false });
    expect(c.conta.turbo).toBe(0);
    expect(c.attivo).toEqual({ tipo: 'turbo', resta: DURATE.turbo, durata: DURATE.turbo });
    expect(c.scelto).toBe('volo');
  });

  it('finita la conta e senza altro, la scelta diventa null', () => {
    const c = createCollezione();
    raccogli(c, 'mappa');
    usa(c, sempre(0));
    expect(c.scelto).toBeNull();
  });

  it('con più bonus dello stesso tipo la scelta resta', () => {
    const c = createCollezione();
    raccogli(c, 'mappa');
    raccogli(c, 'mappa');
    usa(c, sempre(0));
    expect(c.scelto).toBe('mappa');
    expect(c.conta.mappa).toBe(1);
  });

  it('usa due volte di seguito consuma un solo bonus', () => {
    const c = createCollezione();
    raccogli(c, 'turbo');
    raccogli(c, 'turbo');
    expect(usa(c, sempre(0)).esito).toBe('attivato');
    expect(usa(c, sempre(0))).toEqual({ esito: 'occupato' });
    expect(usa(c, sempre(0))).toEqual({ esito: 'occupato' });
    expect(c.conta.turbo).toBe(1);
  });

  it('la sorpresa estrae fra i cinque tipi attivi con il generatore passato', () => {
    const a = createCollezione();
    raccogli(a, 'sorpresa');
    expect(usa(a, sempre(0))).toEqual({ esito: 'attivato', tipo: 'turbo', daSorpresa: true });
    expect(a.conta.sorpresa).toBe(0);
    const b = createCollezione();
    raccogli(b, 'sorpresa');
    expect(usa(b, sempre(0.99))).toEqual({ esito: 'attivato', tipo: 'volo', daSorpresa: true });
    expect(b.attivo!.durata).toBe(DURATE.volo);
    const m = createCollezione();
    raccogli(m, 'sorpresa');
    expect(usa(m, sempre(0.4))).toMatchObject({ tipo: 'mappa' });
  });

  it('tick: restituisce il tipo solo quando finisce', () => {
    const c = createCollezione();
    raccogli(c, 'mappa');
    usa(c, sempre(0));
    expect(tickCollezione(c, 10)).toBeNull();
    expect(c.attivo!.resta).toBeCloseTo(20);
    expect(tickCollezione(c, 19.9)).toBeNull();
    expect(tickCollezione(c, 0.2)).toBe('mappa');
    expect(c.attivo).toBeNull();
    expect(tickCollezione(c, 1)).toBeNull();
  });

  it('interrompi ferma il potere e lascia la collezione', () => {
    const c = createCollezione();
    raccogli(c, 'volo');
    raccogli(c, 'volo');
    usa(c, sempre(0));
    interrompi(c);
    expect(c.attivo).toBeNull();
    expect(c.conta.volo).toBe(1);
    expect(usa(c, sempre(0)).esito).toBe('attivato');
  });
});
