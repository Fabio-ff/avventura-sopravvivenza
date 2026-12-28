import { describe, expect, it } from 'vitest';
import {
  createPlayer,
  POTERI_NORMALI,
  stepPlayer,
  type PlayerInput,
  type PlayerState,
  type Poteri,
} from '../src/player/controller';
import { profileFor } from '../src/player/profiles';
import { box, type Solid } from '../src/world/solids';

const DT = 1 / 60;
const YAW_X = -Math.PI / 2; // "avanti" è +x
const NONE: PlayerInput = { moveX: 0, moveY: 0, walk: false, jump: false, crouch: false };
const slab = (id: number, x0: number, x1: number, top = 0): Solid =>
  box(id, 'fisso', { x: x0, y: top - 1, z: -50 }, { x: x1, y: top, z: 50 });
const floor = [slab(1, -100, 100)];

function run(
  state: PlayerState,
  frames: number,
  input: PlayerInput | ((f: number) => PlayerInput),
  id: string,
  solids: Solid[],
  poteri: Poteri,
  dt = DT,
): { maxY: number } {
  const profile = profileFor(id);
  let maxY = state.position.y;
  for (let f = 0; f < frames; f++) {
    const i = typeof input === 'function' ? input(f) : input;
    stepPlayer(state, i, YAW_X, profile, solids, dt, undefined, poteri);
    maxY = Math.max(maxY, state.position.y);
  }
  return { maxY };
}
const fwd: PlayerInput = { ...NONE, moveY: 1 };
const turbo: Poteri = { ...POTERI_NORMALI, velocita: 2 };
const volo: Poteri = { ...POTERI_NORMALI, vola: true };

describe('turbo e super salto', () => {
  it('il turbo raddoppia la distanza in 1 s', () => {
    const a = createPlayer({ x: 0, y: 0, z: 0 });
    const b = createPlayer({ x: 0, y: 0, z: 0 });
    run(a, 60, fwd, 'golden', floor, POTERI_NORMALI);
    run(b, 60, fwd, 'golden', floor, turbo);
    expect(b.position.x / a.position.x).toBeCloseTo(2, 1);
  });

  it('il turbo vale anche camminando e accovacciati', () => {
    const a = createPlayer({ x: 0, y: 0, z: 0 });
    const b = createPlayer({ x: 0, y: 0, z: 0 });
    run(a, 60, { ...fwd, crouch: true }, 'golden', floor, POTERI_NORMALI);
    run(b, 60, { ...fwd, crouch: true }, 'golden', floor, turbo);
    expect(b.position.x / a.position.x).toBeCloseTo(2, 1);
  });

  it("il super salto raddoppia l'altezza massima (Golden da 1,2 a 2,4 m)", () => {
    const salto = (p: Poteri): number => {
      const s = createPlayer({ x: 0, y: 0, z: 0 });
      run(s, 5, NONE, 'golden', floor, p);
      return run(s, 90, (f) => ({ ...NONE, jump: f < 2 }), 'golden', floor, p).maxY;
    };
    expect(salto(POTERI_NORMALI)).toBeCloseTo(1.2, 1);
    expect(salto({ ...POTERI_NORMALI, salto: 2 })).toBeCloseTo(2.4, 1);
  });

  it('il Ninja in turbo con dt 0,05 non attraversa una scatola larga 0,4 m', () => {
    const palo = box(2, 'fisso', { x: 5, y: 0, z: -1 }, { x: 5.4, y: 3, z: 1 });
    const s = createPlayer({ x: 0, y: 0, z: 0 });
    run(s, 60, fwd, 'ninja', [...floor, palo], turbo, 0.05);
    expect(s.position.x).toBeLessThan(5);
  });
});

describe('volo', () => {
  const sali = { ...NONE, jump: true };
  it('sale tenendo il salto e si ferma a 8 m sopra il suolo', () => {
    const s = createPlayer({ x: 0, y: 0, z: 0 });
    run(s, 3, NONE, 'golden', floor, POTERI_NORMALI);
    run(s, 60, sali, 'golden', floor, volo);
    expect(s.position.y).toBeGreaterThan(3.5);
    expect(s.mode).toBe('vola');
    run(s, 300, sali, 'golden', floor, volo);
    expect(s.position.y).toBeCloseTo(8, 1);
  });

  it('mai oltre y = 11, anche sopra un tetto alto', () => {
    const alto = [slab(1, -100, 100, 6)];
    const s = createPlayer({ x: 0, y: 6, z: 0 });
    run(s, 3, NONE, 'golden', alto, POTERI_NORMALI);
    run(s, 400, sali, 'golden', alto, volo);
    expect(s.position.y).toBeLessThanOrEqual(11 + 1e-6);
    expect(s.position.y).toBeGreaterThan(10.9);
  });

  it('senza comandi resta in quota; accovacciarsi scende', () => {
    const s = createPlayer({ x: 0, y: 0, z: 0 });
    run(s, 3, NONE, 'golden', floor, POTERI_NORMALI);
    run(s, 60, sali, 'golden', floor, volo);
    const y = s.position.y;
    run(s, 120, NONE, 'golden', floor, volo);
    expect(s.position.y).toBeCloseTo(y, 3);
    run(s, 30, { ...NONE, crouch: true }, 'golden', floor, volo);
    expect(s.position.y).toBeLessThan(y - 1.5);
    expect(s.crouching).toBe(false);
  });
});

describe('discesa', () => {
  it('dopo il volo si scende a non più di 2 m/s', () => {
    const s = createPlayer({ x: 0, y: 6, z: 0 });
    let vmin = 0;
    const profile = profileFor('golden');
    const discesa: Poteri = { ...POTERI_NORMALI, discesa: true };
    for (let f = 0; f < 400 && !(f > 5 && s.grounded); f++) {
      const y0 = s.position.y;
      stepPlayer(s, NONE, YAW_X, profile, floor, DT, undefined, discesa);
      vmin = Math.min(vmin, (s.position.y - y0) / DT);
    }
    expect(s.grounded).toBe(true);
    expect(vmin).toBeGreaterThanOrEqual(-2.0001);
    expect(vmin).toBeLessThan(-1.9);
  });
});
