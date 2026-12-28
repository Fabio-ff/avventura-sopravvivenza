import { describe, expect, it } from 'vitest';
import { PX_PER_METRO, finestra, mondoInPixel } from '../src/hud/mappa-logic';

const limiti = { minX: -200, maxX: 200, minZ: -280, maxZ: 160 };

describe('mondoInPixel', () => {
  it('gli angoli del mondo cadono sugli angoli del canvas (nord in alto)', () => {
    expect(mondoInPixel(-200, -280, limiti)).toEqual({ u: 0, v: 0 });
    expect(mondoInPixel(200, 160, limiti)).toEqual({
      u: 400 * PX_PER_METRO,
      v: 440 * PX_PER_METRO,
    });
    expect(mondoInPixel(200, -280, limiti)).toEqual({ u: 400 * PX_PER_METRO, v: 0 });
  });

  it('il centro del mondo sta a metà', () => {
    expect(mondoInPixel(0, -60, limiti)).toEqual({ u: 200 * PX_PER_METRO, v: 220 * PX_PER_METRO });
  });
});

describe('finestra', () => {
  it('è centrata sul giocatore, lato in pixel', () => {
    const w = finestra(0, -60, limiti);
    expect(w.lato).toBe(160 * PX_PER_METRO);
    expect(w.u0).toBe(200 * PX_PER_METRO - 80 * PX_PER_METRO);
    expect(w.v0).toBe(220 * PX_PER_METRO - 80 * PX_PER_METRO);
  });

  it('vicino ai bordi resta dentro il canvas', () => {
    const a = finestra(-200, -280, limiti);
    expect(a).toEqual({ u0: 0, v0: 0, lato: 320 });
    const b = finestra(200, 160, limiti);
    expect(b.u0 + b.lato).toBe(400 * PX_PER_METRO);
    expect(b.v0 + b.lato).toBe(440 * PX_PER_METRO);
    const c = finestra(-190, 150, limiti);
    expect(c.u0).toBe(0);
    expect(c.v0 + c.lato).toBe(440 * PX_PER_METRO);
  });

  it('con un lato diverso e con un mondo più piccolo della finestra non esce dal canvas', () => {
    const piccolo = { minX: 0, maxX: 50, minZ: 0, maxZ: 50 };
    expect(finestra(25, 25, piccolo)).toEqual({ u0: 0, v0: 0, lato: 320 });
    expect(finestra(0, -60, limiti, 80).lato).toBe(160);
  });
});
