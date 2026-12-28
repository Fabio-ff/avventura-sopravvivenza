import { describe, expect, it } from 'vitest';
import { createPlayer } from '../src/player/controller';
import { armaRientro, aggiornaRientro, createRientro } from '../src/player/rientro';

const ok = (x: number): boolean => x < 10;

describe('rientro da posti irraggiungibili', () => {
  it("armato sopra un tetto non raggiungibile riporta all'ultima posizione", () => {
    const p = createPlayer({ x: 0, y: 0, z: 0 });
    const r = createRientro(p.position);
    p.grounded = true;
    p.position = { x: 5, y: 0, z: 0 };
    expect(aggiornaRientro(r, p, ok, false)).toBeNull();
    armaRientro(r);
    p.position = { x: 20, y: 6, z: 0 };
    expect(aggiornaRientro(r, p, ok, true)).toBeNull(); // potere ancora attivo
    expect(aggiornaRientro(r, p, ok, false)).toEqual({ x: 5, y: 0, z: 0 });
    expect(r.armato).toBe(false);
    expect(aggiornaRientro(r, p, ok, false)).toBeNull();
  });

  it('non scatta in aria né senza essere armato', () => {
    const p = createPlayer({ x: 0, y: 0, z: 0 });
    const r = createRientro(p.position);
    p.grounded = true;
    p.position = { x: 20, y: 6, z: 0 };
    expect(aggiornaRientro(r, p, ok, false)).toBeNull();
    armaRientro(r);
    p.grounded = false;
    expect(aggiornaRientro(r, p, ok, false)).toBeNull();
  });

  it('si disarma toccando una cella raggiungibile', () => {
    const p = createPlayer({ x: 0, y: 0, z: 0 });
    const r = createRientro(p.position);
    armaRientro(r);
    p.grounded = true;
    p.position = { x: 3, y: 0, z: 0 };
    aggiornaRientro(r, p, ok, false);
    expect(r.armato).toBe(false);
    p.position = { x: 30, y: 0, z: 0 };
    expect(aggiornaRientro(r, p, ok, false)).toBeNull();
  });
});
