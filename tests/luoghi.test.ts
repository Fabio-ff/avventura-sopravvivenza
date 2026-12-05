// I cinque luoghi dell'esterno (laghetto, ruscello, collina, rovine, campo di massi) sul vero level.json.
import { describe, expect, it } from 'vitest';
import levelJson from '../src/missions/palestra/level.json';
import {
  buildLevel,
  pianteDelLivello,
  validateLevel,
  type LevelBox,
} from '../src/world/build-level';
import { trattiAsciutti, unioneRettangoli } from '../src/world/ambiente';
import { mezzoLato } from '../src/world/foresta';
import { celleSenzaRitorno } from '../src/world/raggiungibile';
import { groundBelow, type Vec3 } from '../src/world/solids';
import { run, type Waypoint } from './aiuti-percorsi';

const level = validateLevel(levelJson);
const esterno = level.esterno!;
const costruito = buildLevel(level);
const SOLIDI = costruito.solids;

/** Le scatole dei luoghi: id da 200 (la palestra usa gli id sotto 200). */
const luoghi: LevelBox[] = level.scatole.filter((b) => b.id >= 200);

const fraLuoghi = (prefisso: string): LevelBox[] =>
  luoghi.filter((b) => b.nome.startsWith(prefisso));

/** Salto da tenere premuto solo in una fascia lunga l'asse x, dal bordo verso l'esterno (si va verso ovest). */
const saltaPrimaDi = (bordoX: number) => (p: Vec3) => p.x > bordoX + 0.05 && p.x < bordoX + 0.6;
/** Come sopra, ma andando verso est. */
const saltaPrimaDiEst = (bordoX: number) => (p: Vec3) => p.x < bordoX - 0.05 && p.x > bordoX - 0.6;

interface Percorso {
  nome: string;
  profilo: string;
  da: Vec3;
  tappe: Waypoint[];
}

const MEZZO_LATO_COLLINA = [10.5, 9, 7.5, 6, 4.5, 3];

const percorsi: Record<string, Percorso> = {
  scalinata: {
    nome: 'scalinata della collina',
    profilo: 'golem',
    da: { x: 120, y: 0, z: -44 },
    tappe: [{ x: 120, z: -60.5, reach: 0.3 }],
  },
  gradoni: {
    nome: 'gradoni della collina',
    profilo: 'golem',
    da: { x: 140, y: 0, z: -60 },
    tappe: [
      ...MEZZO_LATO_COLLINA.map((m): Waypoint => ({
        x: 120 + m - 0.75,
        z: -60,
        reach: 0.3,
        jumpWhen: saltaPrimaDi(120 + m),
      })),
      { x: 120, z: -60, reach: 0.3 },
    ],
  },
  laghetto: {
    nome: 'laghetto',
    profilo: 'golem',
    da: { x: -100, y: 0, z: -40 },
    tappe: [
      { x: -120, z: -40, reach: 0.3 },
      { x: -140, z: -40, reach: 0.3 },
    ],
  },
  ruscello: {
    nome: 'ruscello',
    profilo: 'golem',
    da: { x: -1, y: 0, z: 70 },
    tappe: [
      { x: -1, z: 85, reach: 0.3 },
      { x: -1, z: 100, reach: 0.3 },
    ],
  },
  guado: {
    nome: 'guado',
    profilo: 'golem',
    da: { x: 0, y: 0, z: 78 },
    tappe: [
      { x: 0, z: 83.4, reach: 0.15 },
      { x: 0, z: 85, reach: 0.15 },
      { x: 0, z: 86.6, reach: 0.15 },
      { x: 0, z: 92, reach: 0.3 },
    ],
  },
  arco: {
    nome: 'arco delle rovine',
    profilo: 'golem',
    da: { x: 0, y: 0, z: -188 },
    tappe: [
      { x: 0, z: -195, reach: 0.3 },
      { x: 0, z: -205, reach: 0.3 },
    ],
  },
  masso: {
    nome: 'salita del campo di massi',
    profilo: 'golem',
    da: { x: 124, y: 0, z: -200 },
    tappe: [],
  },
};

/** Il golem cammina da `da` e poi fa le tappe: le tappe di `masso` si calcolano dalla salita. */
function salita(): Waypoint[] {
  const gradini = fraLuoghi('massi: salita').sort((a, b) => a.dimensioni.y - b.dimensioni.y);
  return gradini.map((b): Waypoint => {
    const x0 = b.posizione.x - b.dimensioni.x / 2;
    return {
      x: b.posizione.x,
      z: b.posizione.z,
      reach: 0.3,
      jumpWhen: saltaPrimaDiEst(x0),
    };
  });
}

function fai(chiave: string, tappe: Waypoint[] = percorsi[chiave]!.tappe) {
  const p = percorsi[chiave]!;
  return run(p.profilo, p.da, tappe, SOLIDI);
}

describe('collina', () => {
  it('il golem arriva in cima alla collina dalla scalinata senza saltare', () => {
    const r = fai('scalinata');
    expect(r.maxY).toBeGreaterThanOrEqual(4.8 - 0.01);
    expect(r.state.position.y).toBeCloseTo(4.8, 2);
    expect(r.events).toEqual([]);
  });

  it('il golem sale la scalinata incassata fino in cima e la riscende, senza saltare', () => {
    const su = fai('scalinata');
    expect(su.state.position.y).toBeCloseTo(4.8, 2);
    const giu = run('golem', { x: 120, y: 4.8, z: -61 }, [{ x: 120, z: -44, reach: 0.3 }], SOLIDI);
    expect(giu.state.position.y).toBeCloseTo(0, 3);
    expect(giu.events).toEqual([]);
  });

  it('il golem arriva in cima alla collina dai gradoni da 0,8 m', () => {
    const r = fai('gradoni');
    expect(r.maxY).toBeGreaterThanOrEqual(4.8 - 0.01);
    expect(r.state.position.y).toBeCloseTo(4.8, 2);
  });

  it('ogni gradone è largo almeno 1,5 m per lato e la cima è di 6 per 6 m', () => {
    const gradoni = fraLuoghi('collina: gradone');
    expect(gradoni.length).toBeGreaterThan(0);
    const quote = [0.8, 1.6, 2.4, 3.2, 4.0, 4.8];
    for (const [k, q] of quote.entries()) {
      const pezzi = gradoni.filter((b) => Math.abs(b.posizione.y + b.dimensioni.y / 2 - q) < 1e-9);
      expect(pezzi.length, `quota ${q}`).toBeGreaterThan(0);
      const minX = Math.min(...pezzi.map((b) => b.posizione.x - b.dimensioni.x / 2));
      const maxX = Math.max(...pezzi.map((b) => b.posizione.x + b.dimensioni.x / 2));
      const minZ = Math.min(...pezzi.map((b) => b.posizione.z - b.dimensioni.z / 2));
      const maxZ = Math.max(...pezzi.map((b) => b.posizione.z + b.dimensioni.z / 2));
      expect(maxX - minX, `quota ${q}`).toBeCloseTo(2 * MEZZO_LATO_COLLINA[k]!, 6);
      expect(maxZ - minZ, `quota ${q}`).toBeCloseTo(2 * MEZZO_LATO_COLLINA[k]!, 6);
    }
  });
});

describe('laghetto e ruscello', () => {
  it('il golem attraversa il laghetto e il ruscello camminando', () => {
    const l = fai('laghetto');
    expect(l.state.position.x).toBeLessThan(-139);
    expect(l.state.position.y).toBeCloseTo(0, 3);
    expect(l.events).toEqual([]);
    const s = fai('ruscello');
    expect(s.state.position.z).toBeGreaterThan(99);
    expect(s.state.position.y).toBeCloseTo(0, 3);
    expect(s.events).toEqual([]);
  });

  it('il laghetto e il ruscello sono scavati: il fondo sta a -0,3 m', () => {
    expect(esterno.acque.map((a) => a.nome)).toEqual(
      expect.arrayContaining(['laghetto', 'ruscello']),
    );
    // centro del laghetto, un punto per ogni tratto del ruscello (anche il ramo verso il fiume)
    const punti: [string, number, number][] = [
      ['laghetto', -120, -40],
      ['ruscello ovest', -120, 85],
      ['ruscello scarto', -80, 90],
      ['ruscello centro', -60, 95],
      ['ruscello est', 100, 85],
      ['ramo a sud', 150, 110],
    ];
    for (const [nome, x, z] of punti) expect(groundBelow(SOLIDI, x, z, 0.5), nome).toBe(-0.3);
    // e fuori dall'acqua il suolo sta a 0
    expect(groundBelow(SOLIDI, -100, -40, 0.5)).toBe(0);
    expect(groundBelow(SOLIDI, -60, 85, 0.5)).toBe(0);
    // a piedi nel laghetto il personaggio scende davvero sul fondo
    expect(fai('laghetto').minY).toBeCloseTo(-0.3, 2);
  });

  it('passa il guado sulle pietre', () => {
    const r = fai('guado', percorsi.guado!.tappe.slice(0, 3));
    // in piedi sulla terza pietra: la cima è a quota 0, il fondo a -0,3
    expect(r.state.position.y).toBeCloseTo(0, 3);
    const tutto = fai('guado');
    expect(tutto.state.position.z).toBeGreaterThan(91);
    expect(tutto.events).toEqual([]);
    // sulle pietre non si tocca mai il fondo del ruscello (a -0,3 m)
    expect(tutto.minY).toBeGreaterThanOrEqual(-0.01);
  });

  it('senza le pietre il guado si attraversa sul fondo: il test sopra le distingue', () => {
    const senza = SOLIDI.filter(
      (s) => !luoghi.some((b) => b.id === s.id && b.nome.startsWith('guado:')),
    );
    const r = run('golem', percorsi.guado!.da, percorsi.guado!.tappe, senza);
    expect(r.minY).toBeCloseTo(-0.3, 2);
  });
});

describe('rovine', () => {
  it("il golem passa sotto l'arco delle rovine in piedi", () => {
    const r = fai('arco');
    expect(r.state.position.z).toBeLessThan(-204);
    // sulla platea (alta 0,1 m)
    expect(r.state.position.y).toBeCloseTo(0.1, 3);
    expect(r.events).toEqual([]);
  });

  it("l'architrave sta sopra l'arco a 3,5 m: libero sotto, chiuso sopra", () => {
    // sotto l'arco si sta in piedi sulla platea; da sopra il suolo è la cima dell'architrave
    expect(groundBelow(SOLIDI, 0, -195, 3.4)).toBeCloseTo(0.1, 6);
    expect(groundBelow(SOLIDI, 0, -195, 10)).toBeCloseTo(4.2, 6);
    const architrave = SOLIDI.find(
      (s) => s.min.y > 3 && s.min.y < 4 && s.min.x <= -1.5 && s.max.x >= 1.5,
    );
    expect(architrave?.min.y).toBeCloseTo(3.5, 6);
    // nessuna scatola tra 0,1 e 3,5 m nella luce dell'arco
    const dentro = SOLIDI.filter(
      (s) =>
        s.kind !== 'pericolo' &&
        s.min.x < 1 &&
        s.max.x > -1 &&
        s.min.z < -194.5 &&
        s.max.z > -195.5 &&
        s.max.y > 0.1 &&
        s.min.y < 3.5,
    );
    expect(dentro).toEqual([]);
  });
});

describe('campo di massi', () => {
  it('il golem sale sul masso più alto del campo di massi', () => {
    const r = fai('masso', salita());
    const piuAlto = Math.max(...fraLuoghi('massi:').map((b) => b.posizione.y + b.dimensioni.y / 2));
    expect(r.maxY).toBeGreaterThanOrEqual(piuAlto - 0.01);
    expect(r.state.position.y).toBeCloseTo(piuAlto, 2);
  });

  it('il campo ha venti scatole: quattro di salita e sedici massi alti da 1 a 3 m', () => {
    const tutti = fraLuoghi('massi:');
    expect(tutti.length).toBe(20);
    const liberi = tutti.filter((b) => !b.nome.startsWith('massi: salita'));
    expect(liberi.length).toBe(16);
    for (const b of liberi) {
      expect(b.dimensioni.y).toBeGreaterThanOrEqual(1);
      expect(b.dimensioni.y).toBeLessThanOrEqual(3);
      expect(b.dimensioni.x).toBeGreaterThanOrEqual(1.5);
      expect(b.dimensioni.x).toBeLessThanOrEqual(3);
      expect(b.dimensioni.z).toBeGreaterThanOrEqual(1.5);
      expect(b.dimensioni.z).toBeLessThanOrEqual(3);
    }
    const salita = tutti.filter((b) => b.nome.startsWith('massi: salita'));
    expect(salita.map((b) => b.posizione.y + b.dimensioni.y / 2)).toEqual([0.8, 1.6, 2.4, 3.0]);
  });

  it('tra due massi o meno di 0,3 m o più di 1,2 m: mai una fessura in cui incastrarsi', () => {
    const massi = fraLuoghi('massi:');
    const luce = (a: LevelBox, b: LevelBox): number => {
      const d = (c: 'x' | 'z'): number =>
        Math.max(
          0,
          Math.abs(a.posizione[c] - b.posizione[c]) - (a.dimensioni[c] + b.dimensioni[c]) / 2,
        );
      return Math.hypot(d('x'), d('z'));
    };
    for (let i = 0; i < massi.length; i++) {
      for (let j = i + 1; j < massi.length; j++) {
        const g = luce(massi[i]!, massi[j]!);
        const stretta = g > 0.3 + 1e-9 && g <= 1.2;
        expect(stretta, `${massi[i]!.nome} / ${massi[j]!.nome}: ${g.toFixed(2)} m`).toBe(false);
      }
    }
  });
});

describe('in tutti i luoghi', () => {
  it('nessun luogo fa perdere vite', () => {
    const nellaPalestra = (b: LevelBox): boolean =>
      esterno.impronta.some(
        (i) =>
          b.posizione.x - b.dimensioni.x / 2 >= i.minX &&
          b.posizione.x + b.dimensioni.x / 2 <= i.maxX &&
          b.posizione.z - b.dimensioni.z / 2 >= i.minZ &&
          b.posizione.z + b.dimensioni.z / 2 <= i.maxZ,
      );
    const fuori = level.scatole.filter((b) => b.tipo === 'pericolo' && !nellaPalestra(b));
    expect(fuori).toEqual([]);
    for (const chiave of ['scalinata', 'gradoni', 'laghetto', 'ruscello', 'guado', 'arco']) {
      expect(
        fai(chiave).events.filter((e) => e.type === 'caduto'),
        percorsi[chiave]!.nome,
      ).toEqual([]);
    }
    expect(fai('masso', salita()).events.filter((e) => e.type === 'caduto')).toEqual([]);
  });

  it('nessuna pianta dentro un luogo', () => {
    for (const p of pianteDelLivello(level)) {
      const m = mezzoLato(p);
      for (const b of luoghi) {
        const dentro =
          p.x + m > b.posizione.x - b.dimensioni.x / 2 &&
          p.x - m < b.posizione.x + b.dimensioni.x / 2 &&
          p.z + m > b.posizione.z - b.dimensioni.z / 2 &&
          p.z - m < b.posizione.z + b.dimensioni.z / 2;
        expect(dentro, `pianta in (${p.x}, ${p.z}) dentro "${b.nome}"`).toBe(false);
      }
    }
  });

  it('nessuna sacca senza uscita su tutto il mondo (salto 1,0 m)', () => {
    const celle = celleSenzaRitorno(SOLIDI, esterno.limiti, level.partenza, 1.0);
    expect(celle.slice(0, 10)).toEqual([]);
  });
});

describe('disegno a roccia e sentieri', () => {
  it("gradoni, massi e pietre del guado sono disegnati a roccia (la collina con la cima d'erba)", () => {
    for (const b of luoghi) {
      if (/^(collina: gradone|massi:|guado:|laghetto:)/.test(b.nome)) {
        expect(b.forma, b.nome).toBe(b.nome.startsWith('collina: gradone') ? 'collina' : 'roccia');
      } else {
        expect(b.forma, b.nome).toBeUndefined();
      }
    }
  });

  it('la platea delle rovine è alta 0,1 m e larga 20 x 20 m', () => {
    const p = luoghi.find((b) => b.nome === 'rovine: platea')!;
    expect(p.id).toBe(299);
    expect(p.dimensioni).toEqual({ x: 20, y: 0.1, z: 20 });
    expect(p.posizione.y + p.dimensioni.y / 2).toBeCloseTo(0.1, 6);
  });

  it('validateLevel rifiuta una forma sconosciuta, su scatola mobile, nella palestra o senza esterno', () => {
    const lontana = { ...levelJson.scatole[0], posizione: { x: 60, y: -0.5, z: 60 } };
    const conBox = (extra: Record<string, unknown>) =>
      validateLevel({
        ...levelJson,
        scatole: [...levelJson.scatole, { ...lontana, id: 7000, ...extra }],
      });
    expect(() => conBox({ forma: 'roccia' })).not.toThrow();
    expect(() => conBox({ forma: 'oro' })).toThrow(/forma/);
    expect(() => conBox({ forma: 'roccia', tipo: 'spingibile' })).toThrow(/forma/);
    // dentro la palestra la scatola sparirebbe: la lastra della partenza non può avere una forma
    expect(() =>
      validateLevel({
        ...levelJson,
        scatole: [{ ...levelJson.scatole[0], forma: 'roccia' }, ...levelJson.scatole.slice(1)],
      }),
    ).toThrow(/forma.*palestra/);
    // senza `esterno` nessuno disegna la roccia
    const senzaEsterno = { partenza: levelJson.partenza, scatole: levelJson.scatole };
    expect(() =>
      validateLevel({
        ...senzaEsterno,
        scatole: [...levelJson.scatole, { ...lontana, id: 7000, forma: 'roccia' }],
      }),
    ).toThrow(/forma.*esterno/);
  });

  it('le acque disegnate non si sovrappongono: unione in rettangoli disgiunti', () => {
    const r = unioneRettangoli([
      { minX: 0, maxX: 10, minZ: 0, maxZ: 5 },
      { minX: 8, maxX: 12, minZ: 0, maxZ: 15 },
      { minX: 30, maxX: 40, minZ: 0, maxZ: 5 },
    ]);
    const area = r.reduce((a, q) => a + (q.maxX - q.minX) * (q.maxZ - q.minZ), 0);
    expect(area).toBeCloseTo(10 * 5 + 4 * 15 - 2 * 5 + 10 * 5, 6);
    for (let i = 0; i < r.length; i++)
      for (let j = i + 1; j < r.length; j++) {
        const a = r[i]!;
        const b = r[j]!;
        const sovrapposti =
          a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
        expect(sovrapposti).toBe(false);
      }
  });

  it("il sentiero non si disegna dove passa nell'acqua", () => {
    const acque = [{ minX: -10, maxX: 10, minZ: 82.5, maxZ: 87.5 }];
    const t = trattiAsciutti({ x: 0, z: 80 }, { x: 0, z: 135 }, acque);
    expect(t).toHaveLength(2);
    expect(t[0]![0]).toBe(0);
    expect(t[0]![1]).toBeCloseTo(2.5 / 55, 6);
    expect(t[1]![0]).toBeCloseTo(7.5 / 55, 6);
    expect(t[1]![1]).toBe(1);
    // un tratto tutto all'asciutto resta intero
    expect(trattiAsciutti({ x: 50, z: 0 }, { x: 60, z: 0 }, acque)).toEqual([[0, 1]]);
  });
});

describe('validazione delle acque', () => {
  const conAcqua = (r: Record<string, number>) =>
    validateLevel({
      ...levelJson,
      esterno: { ...levelJson.esterno, acque: [{ nome: 'prova', rettangoli: [r] }] },
    });

  it("validateLevel rifiuta un'acqua che tocca l'impronta della palestra", () => {
    // dentro la sala
    expect(() => conAcqua({ minX: 5, maxX: 20, minZ: -10, maxZ: 0 })).toThrow(/impronta/);
    // solo il bordo del corridoio
    expect(() => conAcqua({ minX: 15, maxX: 25, minZ: -50, maxZ: -40 })).toThrow(/impronta/);
  });

  it("validateLevel accetta un'acqua lontana dalla palestra", () => {
    expect(() => conAcqua({ minX: 40, maxX: 50, minZ: -50, maxZ: -40 })).not.toThrow();
  });
});

describe('limiti riservati', () => {
  it('validateLevel rifiuta più di 20000 tra alberi e rocce', () => {
    const conPiante = (alberi: number, rocce: number) =>
      validateLevel({ ...levelJson, esterno: { ...levelJson.esterno, alberi, rocce } });
    expect(() => conPiante(19000, 1000)).not.toThrow();
    expect(() => conPiante(19000, 1001)).toThrow(/20000/);
  });

  it('validateLevel rifiuta un\'acqua chiamata "fiume"', () => {
    expect(() =>
      validateLevel({
        ...levelJson,
        esterno: {
          ...levelJson.esterno,
          acque: [{ nome: 'fiume', rettangoli: [{ minX: 40, maxX: 50, minZ: -50, maxZ: -40 }] }],
        },
      }),
    ).toThrow(/fiume/);
  });
});
