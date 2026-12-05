import { describe, expect, it } from 'vitest';
import levelJson from '../src/missions/palestra/level.json';
import { validateLevel } from '../src/world/build-level';
import {
  ALTEZZA_MAX_ROCCIA,
  DISTANZA_MIN_TRONCHI,
  QUOTA_MIN_CHIOMA,
  disponiForesta,
  solidiForesta,
  zollaDi,
} from '../src/world/foresta';
import { createPlayer, stepPlayer } from '../src/player/controller';
import { profileFor } from '../src/player/profiles';
import { box, type Solid } from '../src/world/solids';
import { BASE_CHIOMA, distanzaDa, type Piantina, type Rettangolo } from '../src/world/vegetazione';

const esterno = validateLevel(levelJson).esterno!;
const vietati: Rettangolo[] = [{ minX: 60, maxX: 70, minZ: 90, maxZ: 100 }];
const acqua: Rettangolo = { minX: -150, maxX: -130, minZ: 20, maxZ: 40 };
const conAcqua = { ...esterno, acque: [{ nome: 'prova', rettangoli: [acqua] }] };
const piante = disponiForesta(conAcqua, vietati);
const alberi = piante.filter((p) => p.tipo !== 'roccia');
const rocce = piante.filter((p) => p.tipo === 'roccia');

const lato = (p: Piantina): number =>
  p.tipo === 'roccia' ? 0.7 * p.altezza : Math.max(0.6, 0.08 * p.altezza);

/** Distanza dall'asse di una spezzata. */
function distanzaSentiero(s: readonly { x: number; z: number }[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < s.length; i++) {
    const a = s[i]!;
    const b = s[i + 1]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - (a.x + t * dx), z - (a.z + t * dz)));
  }
  return best;
}

describe('disponiForesta', () => {
  it('è deterministica', () => {
    expect(disponiForesta(conAcqua, vietati)).toEqual(piante);
  });

  it('mette circa il numero chiesto', () => {
    expect(alberi.length).toBeGreaterThanOrEqual(esterno.alberi * 0.9);
    expect(rocce.length).toBeGreaterThanOrEqual(esterno.rocce * 0.9);
  });

  describe('rispetta ogni zona vietata', () => {
    it('niente nell’impronta né a meno di 3 m', () => {
      for (const p of piante)
        for (const r of esterno.impronta) expect(distanzaDa(r, p.x, p.z)).toBeGreaterThanOrEqual(3);
    });
    it('niente nelle radure', () => {
      for (const p of piante)
        for (const r of esterno.radure)
          expect(Math.hypot(p.x - r.x, p.z - r.z)).toBeGreaterThanOrEqual(r.raggio);
    });
    it('niente a meno di 2,5 m dall’asse di un sentiero', () => {
      for (const p of piante)
        for (const s of esterno.sentieri)
          expect(distanzaSentiero(s, p.x, p.z)).toBeGreaterThanOrEqual(2.5);
    });
    it('niente nei luoghi vietati allargati di 2 m', () => {
      for (const p of piante) expect(distanzaDa(vietati[0]!, p.x, p.z)).toBeGreaterThanOrEqual(2);
    });
    it('niente nell’acqua', () => {
      for (const p of piante) expect(distanzaDa(acqua, p.x, p.z)).toBeGreaterThan(0);
    });
    it('tutto dentro i limiti', () => {
      const l = esterno.limiti;
      for (const p of piante) {
        expect(p.x - lato(p) / 2).toBeGreaterThanOrEqual(l.minX);
        expect(p.x + lato(p) / 2).toBeLessThanOrEqual(l.maxX);
        expect(p.z - lato(p) / 2).toBeGreaterThanOrEqual(l.minZ);
        expect(p.z + lato(p) / 2).toBeLessThanOrEqual(l.maxZ);
      }
    });
  });

  it('tra due tronchi restano almeno 2 m', () => {
    const s = solidiForesta(piante);
    for (let i = 0; i < s.length; i++) {
      for (let j = i + 1; j < s.length; j++) {
        const a = s[i]!;
        const b = s[j]!;
        if (Math.abs(a.min.x - b.min.x) > 20 || Math.abs(a.min.z - b.min.z) > 20) continue;
        const dx = Math.max(a.min.x - b.max.x, b.min.x - a.max.x, 0);
        const dz = Math.max(a.min.z - b.max.z, b.min.z - a.max.z, 0);
        expect(Math.hypot(dx, dz)).toBeGreaterThanOrEqual(DISTANZA_MIN_TRONCHI);
      }
    }
  });

  it('nessuna chioma sotto i 5 m', () => {
    expect(alberi.length).toBeGreaterThan(0);
    for (const p of alberi)
      expect(p.altezza * BASE_CHIOMA[`${p.tipo}${p.variante}`]!).toBeGreaterThanOrEqual(
        QUOTA_MIN_CHIOMA,
      );
  });

  it('nessuna roccia più alta di 1 m', () => {
    const s = solidiForesta(rocce);
    expect(s.length).toBeGreaterThan(0);
    for (const r of s) expect(r.max.y).toBeLessThanOrEqual(ALTEZZA_MAX_ROCCIA);
    for (const p of rocce) {
      expect(p.altezza).toBeGreaterThanOrEqual(0.8);
      expect(p.altezza).toBeLessThanOrEqual(1.6);
    }
  });

  it('nessun albero1 dentro i limiti', () => {
    expect(piante.some((p) => p.tipo === 'albero' && p.variante === 1)).toBe(false);
  });

  it('la densità varia: ci sono zone fitte e zone rade', () => {
    const conti = new Map<string, number>();
    for (const p of alberi) conti.set(zollaDi(p.x, p.z), (conti.get(zollaDi(p.x, p.z)) ?? 0) + 1);
    const v = [...conti.values()];
    expect(Math.max(...v)).toBeGreaterThan(2 * Math.min(...v));
  });
});

describe('solidiForesta', () => {
  const s = solidiForesta(piante);
  it('id unici da 100000, tronchi sottili, rocce no', () => {
    expect(s).toHaveLength(piante.length);
    expect(new Set(s.map((x) => x.id)).size).toBe(s.length);
    expect(Math.min(...s.map((x) => x.id))).toBe(100000);
    s.forEach((x, i) => {
      expect(x.kind).toBe('fisso');
      expect(x.sottile === true).toBe(piante[i]!.tipo !== 'roccia');
    });
  });
  it('albero: quadrato di lato max(0,6; 0,08 × altezza), alto quanto la pianta', () => {
    const i = piante.findIndex((p) => p.tipo === 'albero');
    const p = piante[i]!;
    const b = s[i]!;
    expect(b.max.x - b.min.x).toBeCloseTo(Math.max(0.6, 0.08 * p.altezza));
    expect(b.max.y).toBeCloseTo(p.altezza);
    expect(b.min.y).toBe(0);
  });
});

describe('zollaDi', () => {
  it('zolle di 60 m', () => {
    expect(zollaDi(1, 1)).toBe(zollaDi(59, 59));
    expect(zollaDi(59, 59)).not.toBe(zollaDi(61, 59));
    expect(zollaDi(-1, 1)).not.toBe(zollaDi(1, 1));
  });
});

describe('contro un tronco', () => {
  it('di sbieco si scivola oltre', () => {
    const suolo = box(1, 'fisso', { x: -50, y: -1, z: -50 }, { x: 50, y: 0, z: 50 });
    // tronco di lato 1 m, sfalsato di 0,3 m rispetto alla diagonale
    const tronco: Solid = {
      ...box(2, 'fisso', { x: 4.8, y: 0, z: -5.5 }, { x: 5.8, y: 12, z: -4.5 }),
      sottile: true,
    };
    const stato = createPlayer({ x: 0, y: 0, z: 0 });
    const profilo = profileFor('golden');
    const d = Math.SQRT1_2;
    for (let n = 0; n < 180; n++)
      stepPlayer(
        stato,
        { moveX: d, moveY: d, walk: false, jump: false, crouch: false },
        0,
        profilo,
        [suolo, tronco],
        1 / 60,
      );
    // ha superato la faccia lontana del tronco (z -5,5) di almeno 2 m
    expect(stato.position.z).toBeLessThan(-7.5);
  });
});
