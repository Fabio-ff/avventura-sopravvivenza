import { describe, expect, it } from 'vitest';
import { muriDiSicurezza, rettangoliSuolo, validateEsterno } from '../src/world/esterno';
import { toSolids, validateLevel } from '../src/world/build-level';

const LIMITI = { minX: -200, maxX: 200, minZ: -280, maxZ: 160 };
const SALA = { minX: -11, maxX: 11, minZ: -92, maxZ: 10 };
const CORRIDOIO = { minX: 11, maxX: 15, minZ: -74, maxZ: -36 };
const PARTENZA = { x: 0, y: 0, z: 0 };

const esterno = () => ({
  limiti: { ...LIMITI },
  impronta: [{ ...SALA }, { ...CORRIDOIO }],
  seme: 1,
  alberi: 10,
  rocce: 5,
  radure: [],
  sentieri: [],
  acque: [],
});

describe('rettangoliSuolo', () => {
  it('copre tutto tranne i buchi', () => {
    const buchi = [SALA, CORRIDOIO];
    const suolo = rettangoliSuolo(LIMITI, buchi);
    // contenimento a intervallo semiaperto: un punto sul bordo comune conta una volta sola
    const dentro = (r: typeof SALA, x: number, z: number) =>
      x >= r.minX && x < r.maxX && z >= r.minZ && z < r.maxZ;
    for (let x = LIMITI.minX; x < LIMITI.maxX; x++) {
      for (let z = LIMITI.minZ; z < LIMITI.maxZ; z++) {
        const inBuco = buchi.some((b) => dentro(b, x, z));
        const n = suolo.filter((r) => dentro(r, x, z)).length;
        expect(n, `x=${x} z=${z}`).toBe(inBuco ? 0 : 1);
      }
    }
  });
});

describe('muriDiSicurezza', () => {
  it('chiude i quattro lati', () => {
    const muri = muriDiSicurezza(LIMITI);
    expect(muri.map((m) => m.id)).toEqual([9001, 9002, 9003, 9004]);
    for (const m of muri) {
      expect(m.min.y).toBe(-1);
      expect(m.max.y).toBe(12);
      expect(m.kind).toBe('fisso');
    }
    const [ovest, est, nord, sud] = muri as [
      (typeof muri)[0],
      (typeof muri)[0],
      (typeof muri)[0],
      (typeof muri)[0],
    ];
    expect(ovest.max.x).toBe(LIMITI.minX);
    expect(ovest.max.x - ovest.min.x).toBe(2);
    expect(est.min.x).toBe(LIMITI.maxX);
    expect(nord.max.z).toBe(LIMITI.minZ);
    expect(sud.min.z).toBe(LIMITI.maxZ);
    // nessun angolo scoperto
    expect(ovest.min.z).toBeLessThanOrEqual(LIMITI.minZ - 2);
    expect(est.max.z).toBeGreaterThanOrEqual(LIMITI.maxZ + 2);
  });
});

describe('validateEsterno', () => {
  it('accetta i dati giusti', () => {
    const e = validateEsterno(esterno(), PARTENZA);
    expect(e.radure).toEqual([]);
    expect(e.impronta).toHaveLength(2);
  });

  it('rifiuta con un messaggio in italiano', () => {
    const prova = (muta: (e: ReturnType<typeof esterno>) => void) => {
      const e = esterno();
      muta(e);
      return () => validateEsterno(e, PARTENZA);
    };
    expect(prova((e) => (e.limiti.minX = -5))).toThrow(/limiti/);
    expect(prova((e) => (e.impronta = [{ minX: 5, maxX: 9, minZ: 5, maxZ: 9 }]))).toThrow(
      /impronta/,
    );
    expect(prova((e) => ((e.sentieri as unknown[]) = [[{ x: 0, z: 0 }]]))).toThrow(/sentiero/);
    expect(prova((e) => ((e.radure as unknown[]) = [{ x: 0, z: 0, raggio: 0 }]))).toThrow(/radura/);
    expect(prova((e) => (e.alberi = -1))).toThrow(/alberi/);
    expect(prova((e) => (e.rocce = -1))).toThrow(/rocce/);
    expect(
      prova(
        (e) =>
          ((e.acque as unknown[]) = [
            { nome: 'fiume', rettangoli: [{ minX: 190, maxX: 250, minZ: 0, maxZ: 10 }] },
          ]),
      ),
    ).toThrow(/limiti/);
  });
});

describe('livello senza esterno', () => {
  const base = () => ({
    partenza: PARTENZA,
    scatole: [
      {
        id: 1,
        tipo: 'fisso',
        posizione: { x: 0, y: -0.5, z: 0 },
        dimensioni: { x: 10, y: 1, z: 10 },
        colore: '#112233',
      },
    ],
  });
  it('si costruisce come oggi', () => {
    const l = validateLevel(base());
    expect(l.esterno).toBeUndefined();
    const solidi = toSolids(l);
    expect(solidi).toHaveLength(1);
    expect(solidi[0]!.min).toEqual({ x: -5, y: -1, z: -5 });
  });
});

describe('id riservati', () => {
  it('rifiuta una scatola del livello con id da 9000 in su', () => {
    const livello = {
      partenza: { x: 0, y: 0, z: 0 },
      scatole: [
        {
          id: 9100,
          tipo: 'fisso',
          posizione: { x: 0, y: -0.5, z: 0 },
          dimensioni: { x: 10, y: 1, z: 10 },
          colore: '#112233',
        },
      ],
    };
    expect(() => validateLevel(livello)).toThrow(/riservati/);
  });
});
