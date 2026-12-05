// Confini naturali del mondo (specifica §5.6): parete di roccia a nord e a est, giungla impenetrabile
// a ovest, grande fiume a sud. Puro, deterministico (seme del livello), senza three.
import type { Esterno } from './esterno';
import { BASE_CHIOMA, rng, type Piantina, type Rettangolo, type TipoPianta } from './vegetazione';
import { box, type Solid } from './solids';

export interface Confini {
  /** Parete, massi, tronchi caduti, massi del fiume: id da 20000. */
  solidi: Solid[];
  /** Alberi della giungla fitta (hanno scatola, come la foresta) e piante solo visive oltre i confini. */
  piante: Piantina[];
  visive: Piantina[];
  /** Zone (x, z) che la foresta deve lasciare libere. */
  occupato: Rettangolo[];
  /** Id delle scatole di `solidi` che sono tronchi caduti (si disegnano in legno). */
  legni: ReadonlySet<number>;
}

export interface Tratto {
  da: number;
  a: number;
  rientro: number;
}

export type Lato = 'nord' | 'est' | 'ovest' | 'sud';

/** Primo id delle scatole dei confini. */
export const ID_CONFINI = 20000;
/** Base delle scatole dei confini: sotto il suolo e sotto il letto del fiume, così non restano fessure. */
const FONDO = -0.3;
const RIENTRO_MIN = 10;
const RIENTRO_MAX = 25;
const TRATTO_MIN = 8;
const TRATTO_MAX = 30;
/** Differenza minima di rientro tra due tratti vicini: il contorno non sembra dritto. */
const SALTO_MIN = 3;
/** Ultimi metri di un lato in cui il confine sfuma in quello vicino. */
const ANGOLO = 30;
const GRADONI = [0.8, 1.6, 2.4] as const;
const PROFONDITA_GRADONE = 2;
const ALTEZZA_PARETE_MIN = 10;
const ALTEZZA_PARETE_MAX = 15;
/** Fascia ai piedi della parete (m dal bordo dei gradoni) con massi e qualche albero. */
const PIEDI = 8;

/** Rientro del confine dal limite, in metri (10–25), lungo un lato: costante a tratti di 8–30 m. */
export function profiloRientro(seme: number, lunghezza: number): Tratto[] {
  const rand = rng(seme);
  const out: Tratto[] = [];
  let pos = 0;
  let prima = -Infinity;
  while (pos < lunghezza) {
    const resto = lunghezza - pos;
    let len = TRATTO_MIN + rand() * (TRATTO_MAX - TRATTO_MIN);
    // l'ultimo tratto non resta sotto i 8 m e nessuno supera i 30
    if (resto - len < TRATTO_MIN) len = resto <= TRATTO_MAX ? resto : resto - TRATTO_MIN;
    len = Math.min(len, resto);
    let rientro: number;
    do rientro = RIENTRO_MIN + rand() * (RIENTRO_MAX - RIENTRO_MIN);
    while (Math.abs(rientro - prima) < SALTO_MIN);
    const a = pos + len >= lunghezza - 1e-9 ? lunghezza : pos + len;
    out.push({ da: pos, a, rientro });
    pos = a;
    prima = rientro;
  }
  return out;
}

/** I profili dei quattro lati (nord/sud lungo x, est/ovest lungo z), dal seme del livello. */
export function profiliConfini(e: Esterno): Record<Lato, Tratto[]> {
  const l = e.limiti;
  const larghezza = l.maxX - l.minX;
  const profondita = l.maxZ - l.minZ;
  return {
    nord: profiloRientro(e.seme + 101, larghezza),
    est: profiloRientro(e.seme + 202, profondita),
    ovest: profiloRientro(e.seme + 303, profondita),
    sud: profiloRientro(e.seme + 404, larghezza),
  };
}

/** Un lato del mondo in coordinate (u lungo il lato, d dal limite verso l'interno). */
interface Quadro {
  lunghezza: number;
  rett(u0: number, u1: number, d0: number, d1: number): Rettangolo;
  punto(u: number, d: number): { x: number; z: number };
}

function quadro(lato: Lato, l: Rettangolo): Quadro {
  switch (lato) {
    case 'nord':
      return {
        lunghezza: l.maxX - l.minX,
        rett: (u0, u1, d0, d1) => ({
          minX: l.minX + u0,
          maxX: l.minX + u1,
          minZ: l.minZ + d0,
          maxZ: l.minZ + d1,
        }),
        punto: (u, d) => ({ x: l.minX + u, z: l.minZ + d }),
      };
    case 'sud':
      return {
        lunghezza: l.maxX - l.minX,
        rett: (u0, u1, d0, d1) => ({
          minX: l.minX + u0,
          maxX: l.minX + u1,
          minZ: l.maxZ - d1,
          maxZ: l.maxZ - d0,
        }),
        punto: (u, d) => ({ x: l.minX + u, z: l.maxZ - d }),
      };
    case 'est':
      return {
        lunghezza: l.maxZ - l.minZ,
        rett: (u0, u1, d0, d1) => ({
          minX: l.maxX - d1,
          maxX: l.maxX - d0,
          minZ: l.minZ + u0,
          maxZ: l.minZ + u1,
        }),
        punto: (u, d) => ({ x: l.maxX - d, z: l.minZ + u }),
      };
    case 'ovest':
      return {
        lunghezza: l.maxZ - l.minZ,
        rett: (u0, u1, d0, d1) => ({
          minX: l.minX + d0,
          maxX: l.minX + d1,
          minZ: l.minZ + u0,
          maxZ: l.minZ + u1,
        }),
        punto: (u, d) => ({ x: l.minX + d, z: l.minZ + u }),
      };
  }
}

/** Forme per le piante dei confini (anche `albero1`: qui la chioma può stare bassa). */
const FORME: readonly [TipoPianta, number][] = [
  ['albero', 0],
  ['albero', 2],
  ['palma', 0],
  ['palma', 1],
  ['albero', 1],
];

/** Contesto di generazione: le liste che si riempiono e il prossimo id. */
interface Ctx {
  e: Esterno;
  l: Rettangolo;
  profili: Record<Lato, Tratto[]>;
  solidi: Solid[];
  piante: Piantina[];
  visive: Piantina[];
  occupato: Rettangolo[];
  legni: Set<number>;
  prossimoId: number;
}

function scatola(ctx: Ctx, r: Rettangolo, y0: number, y1: number): Solid {
  const s = box(
    ctx.prossimoId++,
    'fisso',
    { x: r.minX, y: y0, z: r.minZ },
    { x: r.maxX, y: y1, z: r.maxZ },
  );
  ctx.solidi.push(s);
  return s;
}

function formaCasuale(rand: () => number): [TipoPianta, number] {
  return FORME[Math.floor(rand() * FORME.length)]!;
}

/** Altezza di un albero in cui si cammina sotto: la chioma resta sopra i 5 m. */
function altezzaConChioma(tipo: TipoPianta, variante: number, rand: () => number): number {
  const minima = Math.max(8, 5 / BASE_CHIOMA[`${tipo}${variante}`]!);
  return minima + rand() * (14 - minima);
}

/** Parete di roccia: gradoni da 0,8 m, poi la parete piena fino al limite; massi e alberi ai piedi. */
function parete(ctx: Ctx, lato: 'nord' | 'est'): void {
  const q = quadro(lato, ctx.l);
  const rand = rng(ctx.e.seme + (lato === 'nord' ? 11 : 22));
  for (const t of ctx.profili[lato]) {
    const { da, a, rientro: r } = t;
    const tre = rand() < 1 / 3;
    let altezza = ALTEZZA_PARETE_MIN + rand() * (ALTEZZA_PARETE_MAX - ALTEZZA_PARETE_MIN);
    // verso il fiume la parete scende a gradoni, ma resta sopra i 10 m
    const dalFiume = q.lunghezza - (da + a) / 2;
    if (lato === 'est' && dalFiume < ANGOLO)
      altezza = ALTEZZA_PARETE_MIN + (altezza - ALTEZZA_PARETE_MIN) * (dalFiume / ANGOLO);
    const n = tre ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const dMax = r - i * PROFONDITA_GRADONE;
      scatola(ctx, q.rett(da, a, dMax - PROFONDITA_GRADONE, dMax), FONDO, GRADONI[i]!);
    }
    scatola(ctx, q.rett(da, a, 0, r - n * PROFONDITA_GRADONE), FONDO, altezza);
    ctx.occupato.push(q.rett(da, a, 0, r + PIEDI));

    // massi ai piedi: isolati (almeno 2 m dai gradoni), così non formano buche
    const massi: { x: number; z: number }[] = [];
    const quanti = rand() < 0.75 ? (rand() < 0.4 ? 2 : 1) : 0;
    for (let k = 0; k < quanti; k++) {
      const lato1 = 1 + rand();
      const prof = lato1 * (0.8 + 0.4 * rand());
      const h = 1 + rand();
      const u = da + 2.5 + rand() * Math.max(0, a - da - 5);
      const d = r + 3 + rand() * 3;
      if (massi.some((m) => Math.hypot(q.punto(u, d).x - m.x, q.punto(u, d).z - m.z) < 4)) continue;
      massi.push(q.punto(u, d));
      scatola(ctx, q.rett(u - lato1 / 2, u + lato1 / 2, d - prof / 2, d + prof / 2), FONDO, h);
    }
    // qualche albero ai piedi, lontano dai massi
    if (rand() < 0.5) {
      const [tipo, variante] = formaCasuale(rand);
      if (tipo !== 'albero' || variante !== 1) {
        const p = q.punto(da + 3 + rand() * Math.max(0, a - da - 6), r + 2 + rand() * (PIEDI - 3));
        if (massi.every((m) => Math.hypot(p.x - m.x, p.z - m.z) > 4))
          ctx.piante.push({
            tipo,
            variante,
            x: p.x,
            z: p.z,
            altezza: altezzaConChioma(tipo, variante, rand),
            rotazione: rand() * Math.PI * 2,
          });
      }
    }

    // in cima, piante solo visive
    const profCima = Math.min(7, r - n * PROFONDITA_GRADONE - 1);
    const quante = Math.round(((a - da) * profCima) / 14);
    for (let k = 0; k < quante; k++) {
      const [tipo, variante] = formaCasuale(rand);
      const p = q.punto(da + 0.5 + rand() * (a - da - 1), 1 + rand() * (profCima - 1));
      ctx.visive.push({
        tipo,
        variante,
        x: p.x,
        z: p.z,
        altezza: 6 + rand() * 4,
        rotazione: rand() * Math.PI * 2,
        quota: altezza,
      });
    }
  }
}

/** Genera i confini del mondo dal suo seme. */
export function generaConfini(e: Esterno): Confini {
  const ctx: Ctx = {
    e,
    l: e.limiti,
    profili: profiliConfini(e),
    solidi: [],
    piante: [],
    visive: [],
    occupato: [],
    legni: new Set(),
    prossimoId: ID_CONFINI,
  };
  parete(ctx, 'nord');
  parete(ctx, 'est');
  return {
    solidi: ctx.solidi,
    piante: ctx.piante,
    visive: ctx.visive,
    occupato: ctx.occupato,
    legni: ctx.legni,
  };
}
