import { describe, expect, it } from 'vitest';
import { controllaSfereFisse, generaSfere } from '../src/bonus/posizioni';
import { ORDINE_TIPI } from '../src/bonus/tipi';
import levelJson from '../src/missions/palestra/level.json';
import { buildLevel, validateLevel, type LevelData } from '../src/world/build-level';
import { celleRaggiungibiliQuota, insiemeCelle } from '../src/world/raggiungibile';

const level = validateLevel(levelJson);
const solids = buildLevel(level).solids;
const limiti = level.esterno!.limiti;
const sfere = generaSfere(level, solids);
const raggiungibile = insiemeCelle(
  celleRaggiungibiliQuota(solids, limiti, level.partenza, 1.0),
  limiti,
);

describe('generaSfere sul livello vero', () => {
  it('con lo stesso seme dà la stessa lista', () => {
    expect(generaSfere(level, solids)).toEqual(sfere);
  });

  it('sono 40 più le fisse, tutte di un tipo noto e presenti', () => {
    expect(sfere.length).toBe(40 + (level.bonus?.length ?? 0));
    for (const s of sfere) {
      expect(ORDINE_TIPI).toContain(s.tipo);
      expect(s.attesa).toBe(0);
    }
  });

  it('stanno in celle raggiungibili con salto 1,0 m', () => {
    for (const s of sfere) expect(raggiungibile(s.x, s.z)).toBe(true);
  });

  it('le generate distano almeno 20 m l’una dall’altra', () => {
    const gen = sfere.slice(0, 40);
    for (let i = 0; i < gen.length; i++)
      for (let j = i + 1; j < gen.length; j++)
        expect(Math.hypot(gen[i]!.x - gen[j]!.x, gen[i]!.z - gen[j]!.z)).toBeGreaterThanOrEqual(20);
  });

  it('almeno 3 sfere entro 30 m dalla partenza', () => {
    const p = level.partenza;
    expect(
      sfere.filter((s) => Math.hypot(s.x - p.x, s.z - p.z) <= 30).length,
    ).toBeGreaterThanOrEqual(3);
  });

  it('nessuna sfera dentro una scatola (nemmeno a 0,3 m dal fianco)', () => {
    for (const s of sfere)
      for (const b of solids) {
        if (s.y + 0.3 <= b.min.y || s.y - 0.3 >= b.max.y) continue;
        const d = Math.hypot(
          Math.max(b.min.x - s.x, 0, s.x - b.max.x),
          Math.max(b.min.z - s.z, 0, s.z - b.max.z),
        );
        expect(d).toBeGreaterThan(0.3);
      }
  });
});

describe('masso spingibile', () => {
  it('nessuna sfera a meno di 2 m da una scatola spingibile', () => {
    const s0 = sfere[0]!;
    const masso = {
      id: 5000,
      kind: 'spingibile' as const,
      min: { x: s0.x + 1.2, y: 0, z: s0.z - 0.5 },
      max: { x: s0.x + 2.2, y: 1, z: s0.z + 0.5 },
    };
    const con = generaSfere(level, [...solids, masso]);
    expect(con.length).toBeGreaterThan(0);
    for (const s of con.slice(0, 40)) {
      const d = Math.hypot(
        Math.max(masso.min.x - s.x, 0, s.x - masso.max.x),
        Math.max(masso.min.z - s.z, 0, s.z - masso.max.z),
      );
      expect(d).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('sfere fisse', () => {
  const conFissa = (x: number, z: number): LevelData => ({
    ...level,
    bonus: [{ x, y: 1, z, tipo: 'volo' }],
  });

  it('una fissa in una cella raggiungibile si aggiunge in coda', () => {
    const l = conFissa(0, 0);
    const s = generaSfere(l, solids);
    expect(s.length).toBe(41);
    expect(s[40]).toEqual({ x: 0, y: 1, z: 0, tipo: 'volo', attesa: 0 });
  });

  it('una fissa fuori dalle celle raggiungibili fa fallire il controllo', () => {
    expect(() => controllaSfereFisse(conFissa(-199.5, -279.5), solids)).toThrow(/raggiungibile/);
    expect(() => generaSfere(conFissa(-199.5, -279.5), solids)).toThrow();
  });
});

describe('validateLevel e bonus', () => {
  const base = JSON.parse(JSON.stringify(levelJson)) as Record<string, unknown>;
  it('accetta bonus validi', () => {
    const l = validateLevel({ ...base, bonus: [{ x: 1, y: 1, z: 2, tipo: 'mappa' }] });
    expect(l.bonus).toEqual([{ x: 1, y: 1, z: 2, tipo: 'mappa' }]);
  });
  it('rifiuta un tipo sconosciuto', () => {
    expect(() => validateLevel({ ...base, bonus: [{ x: 1, y: 1, z: 2, tipo: 'rosa' }] })).toThrow(
      /tipo/,
    );
  });
  it('rifiuta un numero non finito', () => {
    expect(() =>
      validateLevel({ ...base, bonus: [{ x: Infinity, y: 1, z: 2, tipo: 'mappa' }] }),
    ).toThrow(/numero/);
  });
});
