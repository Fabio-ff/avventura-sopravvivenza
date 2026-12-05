import { describe, expect, it } from 'vitest';
import levelJson from '../src/missions/palestra/level.json';
import { createGriglia, solidiVicini } from '../src/world/griglia';
import { toSolids, validateLevel } from '../src/world/build-level';
import { rng } from '../src/world/vegetazione';
import { box, type Solid } from '../src/world/solids';
import { createPlayer, stepPlayer } from '../src/player/controller';
import { profileFor } from '../src/player/profiles';

function scatoleCasuali(n: number): Solid[] {
  const r = rng(7);
  return Array.from({ length: n }, (_, i) => {
    const x = -200 + r() * 400;
    const z = -280 + r() * 440;
    return box(
      i + 1,
      'fisso',
      { x, y: -1, z },
      { x: x + 0.5 + r() * 30, y: 1 + r() * 5, z: z + 0.5 + r() * 30 },
    );
  });
}

function toccano(s: Solid, x: number, z: number, raggio: number): boolean {
  const dx = Math.max(s.min.x - x, 0, x - s.max.x);
  const dz = Math.max(s.min.z - z, 0, z - s.max.z);
  return dx * dx + dz * dz <= raggio * raggio;
}

describe('griglia', () => {
  const fissi = scatoleCasuali(500);
  const griglia = createGriglia(fissi);
  const r = rng(11);
  const punti = Array.from({ length: 50 }, () => ({
    x: -210 + r() * 420,
    z: -290 + r() * 460,
    raggio: 1 + r() * 30,
  }));

  it('vicini restituisce tutte e sole le scatole che toccano il cerchio', () => {
    for (const p of punti) {
      const attesi = fissi.filter((s) => toccano(s, p.x, p.z, p.raggio));
      expect(griglia.vicini(p.x, p.z, p.raggio, [])).toEqual(attesi);
    }
  });

  it("l'ordine è quello della lista d'origine", () => {
    for (const p of punti) {
      const ids = griglia.vicini(p.x, p.z, 40, []).map((s) => s.id);
      expect(ids).toEqual([...ids].sort((a, b) => a - b));
    }
  });

  it('una scatola enorme (400 × 440 m) compare una volta sola', () => {
    const enorme = box(1, 'fisso', { x: -200, y: -1, z: -280 }, { x: 200, y: 0, z: 160 });
    const g = createGriglia([enorme, ...scatoleCasuali(5).map((s) => ({ ...s, id: s.id + 10 }))]);
    const out = g.vicini(0, 0, 100, []);
    expect(out.filter((s) => s === enorme)).toHaveLength(1);
  });

  it('non alloca: riusa out', () => {
    const out: Solid[] = [fissi[0]!, fissi[1]!, fissi[2]!];
    const dopo = griglia.vicini(punti[0]!.x, punti[0]!.z, 3, out);
    expect(dopo).toBe(out);
    expect(out.length).toBe(fissi.filter((s) => toccano(s, punti[0]!.x, punti[0]!.z, 3)).length);
  });
});

describe('percorsi con i vicini', () => {
  const level = validateLevel(levelJson);
  const DT = 1 / 60;

  function percorso(profilo: string, mete: [number, number][], conGriglia: boolean) {
    const solids = toSolids(level);
    const fissi = solids.filter((s) => s.kind === 'fisso');
    const mobili = solids.filter((s) => s.kind !== 'fisso');
    const griglia = createGriglia(fissi);
    const out: Solid[] = [];
    const state = createPlayer(level.partenza);
    const profile = profileFor(profilo);
    const posizioni: { x: number; y: number; z: number }[] = [];
    for (const [mx, mz] of mete) {
      for (let n = 0; n < 60 * 20; n++) {
        const dx = mx - state.position.x;
        const dz = mz - state.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.4) break;
        const lista = conGriglia ? solidiVicini(griglia, mobili, state.position, out) : solids;
        stepPlayer(
          state,
          { moveX: dx / d, moveY: -dz / d, walk: false, jump: n % 90 === 0, crouch: false },
          0,
          profile,
          lista,
          DT,
        );
        posizioni.push({ ...state.position });
      }
    }
    return posizioni;
  }

  it('moveBody dà lo stesso risultato con vicini e con la lista completa', () => {
    const percorsi: [string, [number, number][]][] = [
      [
        'golden',
        [
          [0, -7.6],
          [0, -12],
          [8.75, -16],
          [8.75, -27],
          [5, -36],
          [12.5, -38.5],
          [12.5, -67.5],
        ],
      ],
      [
        'ninja',
        [
          [0, -12],
          [0, -28],
          [0, -37],
          [0, -44],
          [3, -50],
          [0, -56],
        ],
      ],
    ];
    for (const [profilo, mete] of percorsi) {
      const a = percorso(profilo, mete, true);
      const b = percorso(profilo, mete, false);
      expect(a.length).toBeGreaterThan(100);
      expect(a).toEqual(b);
    }
  });
});

describe('solidiVicini', () => {
  it('dopo un teletrasporto il passo successivo vede le scatole del posto nuovo', () => {
    const vicina = box(1, 'fisso', { x: -2, y: -1, z: -2 }, { x: 2, y: 0, z: 2 });
    const lontana = box(2, 'fisso', { x: 148, y: -1, z: -2 }, { x: 152, y: 0, z: 2 });
    const mobile = box(3, 'spingibile', { x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 });
    const g = createGriglia([vicina, lontana]);
    const out: Solid[] = [];
    expect(solidiVicini(g, [mobile], { x: 0, z: 0 }, out)).toEqual([vicina, mobile]);
    expect(solidiVicini(g, [mobile], { x: 150, z: 0 }, out)).toEqual([lontana, mobile]);
    expect(out).toHaveLength(2);
  });
});
