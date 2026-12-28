import { describe, expect, it } from 'vitest';
import { createPlayer, POTERI_NORMALI, type Poteri } from '../src/player/controller';
import { createLives } from '../src/player/lives';
import { createInputGate, inputBlocked } from '../src/player/respawn';
import {
  armaRientro,
  aggiornaRientro,
  createRientro,
  eseguiRientro,
  gestisciCaduta,
} from '../src/player/rientro';
import type { Solid } from '../src/world/solids';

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

describe('esecuzione del rientro e cadute con i poteri', () => {
  const pavimento: Solid = {
    id: 1,
    kind: 'fisso',
    min: { x: -50, y: -1, z: -50 },
    max: { x: 50, y: 0, z: 50 },
  };

  it('il rientro blocca i comandi e lascia il punto sicuro raggiungibile di prima', () => {
    const p = createPlayer({ x: 0, y: 0, z: 0 });
    p.safePoint = { x: 2, y: 0, z: 2 };
    const gate = createInputGate();
    eseguiRientro(p, { x: 5, y: 0, z: 0 }, [pavimento], gate, ok);
    expect(p.position).toEqual({ x: 5, y: 0, z: 0 });
    expect(p.safePoint).toEqual({ x: 2, y: 0, z: 2 });
    expect(inputBlocked(gate)).toBe(true);
  });

  it('se il punto sicuro era su un posto irraggiungibile diventa il punto del rientro', () => {
    const p = createPlayer({ x: 0, y: 0, z: 0 });
    p.safePoint = { x: 20, y: 6, z: 0 };
    eseguiRientro(p, { x: 5, y: 0, z: 0 }, [pavimento], createInputGate(), ok);
    expect(p.safePoint).toEqual({ x: 5, y: 0, z: 0 });
  });

  it('caduta durante la discesa dopo il volo: punto sicuro, nessuna vita persa, discesa finita', () => {
    const p = createPlayer({ x: 0, y: 0, z: 0 });
    p.safePoint = { x: 2, y: 0, z: 2 };
    p.position = { x: 8, y: -5, z: 0 };
    const lives = createLives(3);
    const gate = createInputGate();
    const poteri: Poteri = { ...POTERI_NORMALI, discesa: true };
    expect(gestisciCaduta(p, lives, [pavimento], gate, poteri, false)).toBe(true);
    expect(lives.vite).toBe(3);
    expect(poteri.discesa).toBe(false);
    expect(p.position).toEqual({ x: 2, y: 0, z: 2 });
    expect(inputBlocked(gate)).toBe(true);
  });

  it('caduta con immunità: punto sicuro senza perdere vite; senza poteri: una vita in meno', () => {
    const p = createPlayer({ x: 0, y: 0, z: 0 });
    const lives = createLives(3);
    const poteri: Poteri = { ...POTERI_NORMALI };
    expect(gestisciCaduta(p, lives, [pavimento], createInputGate(), poteri, true)).toBe(true);
    expect(lives.vite).toBe(3);
    expect(gestisciCaduta(p, lives, [pavimento], createInputGate(), poteri, false)).toBe(true);
    expect(lives.vite).toBe(2);
  });
});
