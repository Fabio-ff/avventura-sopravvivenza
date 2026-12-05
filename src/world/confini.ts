// Confini naturali del mondo (specifica §5.6): parete di roccia a nord e a est, giungla impenetrabile
// a ovest, grande fiume a sud. Puro, deterministico (seme del livello), senza three.
import type { Esterno } from './esterno';
import { distanzaSentiero, mezzoLato } from './foresta';
import { box, type Solid } from './solids';
import { BASE_CHIOMA, rng, type Piantina, type Rettangolo, type TipoPianta } from './vegetazione';

/**
 * Come si disegna una scatola dei confini: `parete` (gradoni e muro: roccia che copre la scatola),
 * `massa` (massa di roccia dietro la fila del fiume), `masso` (masso tondeggiante), `legno` (tronco caduto).
 */
export type TipoScatola = 'parete' | 'massa' | 'masso' | 'legno';

/** Un ciuffo di canne (solo aspetto): dove sta e quanto è alto. */
export interface Canneto {
  x: number;
  z: number;
  altezza: number;
}

export interface Confini {
  /** Parete, massi, tronchi caduti, massi del fiume: id da 20000. */
  solidi: Solid[];
  /** Alberi della giungla fitta (hanno scatola, come la foresta) e piante solo visive oltre i confini. */
  piante: Piantina[];
  visive: Piantina[];
  /** Zone (x, z) che la foresta deve lasciare libere. */
  occupato: Rettangolo[];
  /** Come si disegna ogni scatola di `solidi` (per id). */
  tipi: ReadonlyMap<number, TipoScatola>;
  /** Canneti solo visivi lungo la riva e davanti ai massi del fiume. */
  canneti: Canneto[];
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
/** Dal limite, tratto di parete senza gradoni attorno agli angoli con l'altra parete e il fiume (più del rientro massimo). */
const ANGOLO_LIBERO = RIENTRO_MAX + 1;
/** Fin dove (m dal capo nord-ovest) la giungla sale sul primo gradone. */
const ALTRO_GRADONI = ANGOLO_LIBERO + 30;
const GRADONI = [0.8, 1.6, 2.4] as const;
const PROFONDITA_GRADONE = 2;
const ALTEZZA_PARETE_MIN = 10;
const ALTEZZA_PARETE_MAX = 15;
/** Fascia ai piedi della parete (m dal bordo dei gradoni) con massi e qualche albero. */
const PIEDI = 8;
/** Quota del letto del fiume e delle acque basse. */
const FONDO_ACQUA = -0.3;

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

/**
 * Un sentiero che finisce vicino al fiume deve finire sulla riva: i tratti della riva attorno a
 * quel punto prendono il rientro che porta la riva fin lì, i vicini si scostano di almeno 3 m.
 */
function ritoccaRiva(e: Esterno, sud: Tratto[]): Tratto[] {
  const l = e.limiti;
  for (const s of e.sentieri) {
    for (const p of [s[0]!, s[s.length - 1]!]) {
      if (p.z < l.maxZ - RIENTRO_MAX - 5 || p.z > l.maxZ) continue;
      const rientro = Math.min(RIENTRO_MAX, Math.max(RIENTRO_MIN, l.maxZ - p.z));
      const u = p.x - l.minX;
      sud.forEach((t, i) => {
        if (t.a < u - 2 || t.da > u + 2) return;
        t.rientro = rientro;
        for (const j of [i - 1, i + 1]) {
          const v = sud[j];
          if (!v || Math.abs(v.rientro - rientro) >= SALTO_MIN) continue;
          v.rientro =
            rientro - SALTO_MIN >= RIENTRO_MIN ? rientro - SALTO_MIN : rientro + SALTO_MIN;
        }
      });
    }
  }
  return sud;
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
    sud: ritoccaRiva(e, profiloRientro(e.seme + 404, larghezza)),
  };
}

export interface TrattoFiume extends Tratto {
  /** Larghezza dell'acqua bassa tra la riva e la fila di massi, in metri (4–6). */
  acqua: number;
}

const ACQUA_MIN = 4;
const ACQUA_MAX = 6;

function conAcqua(e: Esterno, sud: readonly Tratto[]): TrattoFiume[] {
  const rand = rng(e.seme + 505);
  return sud.map((t) => ({ ...t, acqua: ACQUA_MIN + rand() * (ACQUA_MAX - ACQUA_MIN) }));
}

/** Il fiume a sud: per ogni tratto la riva (rientro) e la larghezza dell'acqua bassa. */
export function profiloFiume(e: Esterno): TrattoFiume[] {
  return conAcqua(e, profiliConfini(e).sud);
}

/** Acqua bassa del fiume: un rettangolo per tratto, dalla riva al limite sud. */
export function rettangoliFiume(e: Esterno): Rettangolo[] {
  const q = quadro('sud', e.limiti);
  return profiliConfini(e).sud.map((t) => q.rett(t.da, t.a, 0, t.rientro));
}

/** Tratto del profilo che contiene la coordinata `u` (lungo il lato). */
function trattoIn<T extends Tratto>(tratti: readonly T[], u: number): T {
  return (
    tratti.find((t) => u >= t.da && u <= t.a) ?? (u < 0 ? tratti[0]! : tratti[tratti.length - 1]!)
  );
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
  fiume: TrattoFiume[];
  solidi: Solid[];
  piante: Piantina[];
  visive: Piantina[];
  occupato: Rettangolo[];
  tipi: Map<number, TipoScatola>;
  canneti: Canneto[];
  prossimoId: number;
}

function scatola(
  ctx: Ctx,
  r: Rettangolo,
  y0: number,
  y1: number,
  tipo: TipoScatola = 'parete',
): Solid {
  const s = box(
    ctx.prossimoId++,
    'fisso',
    { x: r.minX, y: y0, z: r.minZ },
    { x: r.maxX, y: y1, z: r.maxZ },
  );
  s.opaco = true;
  ctx.solidi.push(s);
  ctx.tipi.set(s.id, tipo);
  return s;
}

function formaCasuale(rand: () => number): [TipoPianta, number] {
  return FORME[Math.floor(rand() * FORME.length)]!;
}

/** Forme per la giungla fitta e le piante solo visive: più coni e palme, che hanno meno triangoli. */
const FORME_LEGGERE: readonly [TipoPianta, number][] = [
  ['albero', 1],
  ['albero', 1],
  ['albero', 1],
  ['albero', 1],
  ['palma', 0],
  ['palma', 1],
  ['albero', 0],
  ['albero', 2],
];

function formaLeggera(rand: () => number): [TipoPianta, number] {
  return FORME_LEGGERE[Math.floor(rand() * FORME_LEGGERE.length)]!;
}

/** Altezza di un albero in cui si cammina sotto: la chioma resta sopra i 5 m. */
function altezzaConChioma(tipo: TipoPianta, variante: number, rand: () => number): number {
  const minima = Math.max(8, 5 / BASE_CHIOMA[`${tipo}${variante}`]!);
  return minima + rand() * (14 - minima);
}

/** Parete di roccia: gradoni da 0,8 m, poi la parete piena fino al limite; massi e alberi ai piedi. */
function parete(ctx: Ctx, lato: 'nord' | 'est'): void {
  const l = ctx.l;
  const q = quadro(lato, l);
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
    // Negli angoli (ANGOLO_LIBERO m dai due capi) non ci sono gradoni e la parete arriva fino al bordo:
    // una nicchia chiusa tra gradoni e massi sarebbe una buca da cui non si esce, e i gradoni dietro
    // la linea della giungla porterebbero fino al muro di sicurezza.
    const da1 = Math.max(da, ANGOLO_LIBERO);
    const fine = Math.min(a, q.lunghezza - ANGOLO_LIBERO);
    const congradoni = fine - da1 >= 0.5;
    if (congradoni) {
      for (let i = 0; i < n; i++) {
        const dMax = r - i * PROFONDITA_GRADONE;
        scatola(ctx, q.rett(da1, fine, dMax - PROFONDITA_GRADONE, dMax), FONDO, GRADONI[i]!);
      }
    }
    const pieni = congradoni
      ? [
          [da, da1],
          [fine, a],
        ]
      : [[da, a]];
    for (const [u0, u1] of pieni as [number, number][])
      if (u1 - u0 > 1e-9)
        scatola(ctx, q.rett(u0, u1, r - n * PROFONDITA_GRADONE, r), FONDO, altezza);
    // a nord-ovest la giungla sale sul primo gradone, subito a est della linea
    if (lato === 'nord' && congradoni) {
      const centro = r - PROFONDITA_GRADONE / 2;
      for (let u = da1 + 1; u < Math.min(fine, ALTRO_GRADONI) - 0.5; u += 2.4 + rand() * 0.8) {
        const [tipo, variante] = formaCasuale(rand);
        const p = q.punto(u, centro);
        ctx.piante.push({
          tipo,
          variante,
          x: p.x,
          z: p.z,
          altezza: 6 + rand() * 3,
          rotazione: rand() * Math.PI * 2,
          quota: GRADONI[0],
        });
      }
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
      scatola(
        ctx,
        q.rett(u - lato1 / 2, u + lato1 / 2, d - prof / 2, d + prof / 2),
        FONDO,
        h,
        'masso',
      );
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
      const [tipo, variante] = formaLeggera(rand);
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

/** Indice a celle di 4 m delle scatole in pianta delle piante dei confini: distanza minima tra tronchi. */
class Indice {
  private celle = new Map<number, { x: number; z: number; m: number }[]>();
  private chiave(ix: number, iz: number): number {
    return ix * 4096 + iz;
  }
  aggiungi(x: number, z: number, m: number): void {
    const k = this.chiave(Math.floor(x / 4), Math.floor(z / 4));
    const lista = this.celle.get(k);
    if (lista) lista.push({ x, z, m });
    else this.celle.set(k, [{ x, z, m }]);
  }
  /** Distanza tra le scatole più vicine (Infinity se non ce ne sono entro 4 m). */
  distanza(x: number, z: number, m: number): number {
    let best = Infinity;
    const cx = Math.floor(x / 4);
    const cz = Math.floor(z / 4);
    for (let i = cx - 1; i <= cx + 1; i++)
      for (let j = cz - 1; j <= cz + 1; j++)
        for (const q of this.celle.get(this.chiave(i, j)) ?? []) {
          const dx = Math.max(Math.abs(q.x - x) - q.m - m, 0);
          const dz = Math.max(Math.abs(q.z - z) - q.m - m, 0);
          best = Math.min(best, Math.hypot(dx, dz));
        }
    return best;
  }
}

/** Vero se (x, z) è a più di `margine` m da radure e sentieri. */
function lontanoDaiPercorsi(e: Esterno, x: number, z: number, margine: number): boolean {
  for (const r of e.radure) if (Math.hypot(x - r.x, z - r.z) < r.raggio + margine) return false;
  for (const s of e.sentieri) if (distanzaSentiero(s, x, z) < margine) return false;
  return true;
}

/** Profondità (m) della fascia in cui la foresta si infittisce prima della giungla. */
const FASCIA_GIUNGLA = 20;
/** Oltre il limite ovest: quanto si estende la giungla solo visiva. */
const ORIZZONTE_GIUNGLA = 40;

/**
 * Giungla a ovest: sulla linea del profilo i tronchi stanno a meno di 0,5 m l'uno dall'altro, con
 * massi nei varchi e tronchi caduti davanti; nei 20 m prima la foresta si infittisce; dietro, giungla
 * solo visiva. La linea nasce dalla parete a nord e finisce nella fila di massi del fiume.
 */
function giungla(ctx: Ctx): void {
  const { e, l } = ctx;
  const tratti = ctx.profili.ovest;
  const nord = ctx.profili.nord;
  const rand = rng(e.seme + 33);
  const frontNord = (x: number): number => l.minZ + trattoIn(nord, x - l.minX).rientro;
  const bancaSud = (x: number): number => l.maxZ - trattoIn(ctx.fiume, x - l.minX).rientro;
  const filaSud = (x: number): number => bancaSud(x) + trattoIn(ctx.fiume, x - l.minX).acqua;
  const quotaIn = (x: number, z: number): number | undefined =>
    z >= bancaSud(x) ? FONDO_ACQUA : undefined;
  const indice = new Indice();

  // la linea: tratti lungo z alla distanza del profilo, raccordati da tratti lungo x
  const pts: { x: number; z: number }[] = [];
  tratti.forEach((t) => {
    const x = l.minX + t.rientro;
    pts.push({ x, z: l.minZ + t.da }, { x, z: l.minZ + t.a });
  });
  const ultimo = pts[pts.length - 1]!;
  ultimo.z = Math.min(l.maxZ - 0.5, filaSud(ultimo.x) + 2);
  const cum = [0];
  for (let i = 1; i < pts.length; i++)
    cum.push(cum[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.z - pts[i - 1]!.z));
  const lunga = cum[cum.length - 1]!;
  const su = (s: number): { x: number; z: number; tx: number; tz: number } => {
    let i = 1;
    while (i < pts.length - 1 && cum[i]! < s) i++;
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const len = cum[i]! - cum[i - 1]! || 1;
    const f = Math.min(1, Math.max(0, (s - cum[i - 1]!) / len));
    return {
      x: a.x + (b.x - a.x) * f,
      z: a.z + (b.z - a.z) * f,
      tx: (b.x - a.x) / len,
      tz: (b.z - a.z) / len,
    };
  };
  // si parte dove la linea esce dalla parete a nord
  let s0 = 0;
  for (; s0 < lunga; s0 += 0.05) {
    const p = su(s0);
    if (p.z >= frontNord(p.x)) break;
  }

  const tronco = (x: number, z: number, altezza: number, forma: [TipoPianta, number]): number => {
    const p: Piantina = {
      tipo: forma[0],
      variante: forma[1],
      x,
      z,
      altezza,
      rotazione: rand() * Math.PI * 2,
    };
    const q = quotaIn(x, z);
    if (q !== undefined) p.quota = q;
    ctx.piante.push(p);
    const m = mezzoLato(p);
    indice.aggiungi(x, z, m);
    return m;
  };
  const prossimo = (): { forma: [TipoPianta, number]; altezza: number } => ({
    forma: formaCasuale(rand),
    altezza: 6 + rand() * 4,
  });

  let cur = prossimo();
  let m = mezzoLato({ tipo: cur.forma[0], altezza: cur.altezza });
  for (let s = s0 + m; s <= lunga;) {
    const p = su(s);
    const scarto = (rand() - 0.5) * 0.3;
    const x = p.x - p.tz * scarto;
    const z = p.z + p.tx * scarto;
    tronco(x, z, cur.altezza, cur.forma);
    const succ = prossimo();
    const m2 = mezzoLato({ tipo: succ.forma[0], altezza: succ.altezza });
    const varco = 0.1 + rand() * 0.3;
    // un masso nel varco
    if (rand() < 0.3) {
      const c = su(s + m + varco / 2);
      const lato = 0.9 + rand() * 0.5;
      const h = 1.2 + rand() * 0.6;
      scatola(
        ctx,
        { minX: c.x - lato / 2, maxX: c.x + lato / 2, minZ: c.z - lato / 2, maxZ: c.z + lato / 2 },
        quotaIn(c.x, c.z) ?? FONDO,
        h,
        'masso',
      );
    }
    s += m + varco + m2;
    cur = succ;
    m = m2;
  }

  tratti.forEach((t) => {
    const x = l.minX + t.rientro;
    const z0 = l.minZ + t.da;
    const z1 = l.minZ + t.a;
    ctx.occupato.push({ minX: l.minX - 1, maxX: x + FASCIA_GIUNGLA + 1, minZ: z0, maxZ: z1 });

    // tronco caduto davanti alla linea, lungo la linea
    const lungo = Math.min(5, t.a - t.da - 7);
    if (lungo >= 3 && rand() < 0.7) {
      const zc = z0 + 3.5 + lungo / 2 + rand() * (t.a - t.da - 7 - lungo);
      if (zc + lungo / 2 < bancaSud(x) - 1 && zc - lungo / 2 > frontNord(x) + 1) {
        const xc = x + 3;
        scatola(
          ctx,
          { minX: xc - 0.3, maxX: xc + 0.3, minZ: zc - lungo / 2, maxZ: zc + lungo / 2 },
          0,
          0.6,
          'legno',
        );
      }
    }

    // la foresta si infittisce verso la linea
    const tentativi = Math.round((t.a - t.da) * FASCIA_GIUNGLA * 0.22);
    for (let k = 0; k < tentativi; k++) {
      const f = rand();
      const px = x + 1.2 + f * (FASCIA_GIUNGLA - 1.2);
      const pz = z0 + rand() * (z1 - z0);
      if (rand() >= Math.pow(1 - f, 1.2)) continue;
      if (pz < frontNord(px) + PIEDI || pz > bancaSud(px) - 1.5) continue;
      if (!lontanoDaiPercorsi(e, px, pz, 3)) continue;
      const forma = formaLeggera(rand);
      const altezza = 5 + rand() * 5;
      const mm = mezzoLato({ tipo: forma[0], altezza });
      if (indice.distanza(px, pz, mm) < 0.8 + 2.2 * f) continue;
      tronco(px, pz, altezza, forma);
    }

    // dietro la linea: giungla solo visiva fino alla nebbia
    const profondo = x - 1.3 - (l.minX - ORIZZONTE_GIUNGLA);
    const quanteVisive = Math.round(((t.a - t.da) * profondo) / 22);
    for (let k = 0; k < quanteVisive; k++) {
      const px = l.minX - ORIZZONTE_GIUNGLA + rand() * profondo;
      const pz = z0 + rand() * (z1 - z0);
      const cx = Math.min(l.maxX, Math.max(l.minX, px));
      if (px >= l.minX && pz < frontNord(cx)) continue;
      if (pz >= bancaSud(cx)) continue;
      const [tipo, variante] = formaLeggera(rand);
      ctx.visive.push({
        tipo,
        variante,
        x: px,
        z: pz,
        altezza: 7 + rand() * 6,
        rotazione: rand() * Math.PI * 2,
      });
    }
  });
}

/** Larghezza (m) del piano d'acqua oltre il limite sud: la riva opposta sta più in là. */
export const LARGHEZZA_FIUME_OLTRE = 50;
/** Altezza minima dei massi del fiume sopra il letto. */
const MASSI_SOPRA_LETTO = 3.5;

/**
 * Grande fiume a sud: riva lungo il profilo, 4–6 m di acqua bassa, poi una fila senza varchi di
 * massi (una massa dietro e blocchi irregolari davanti), canneti solo visivi, e oltre il limite
 * il piano d'acqua con la riva opposta coperta di giungla solo visiva.
 */
function fiume(ctx: Ctx): void {
  const { e, l } = ctx;
  const q = quadro('sud', l);
  const rand = rng(e.seme + 44);
  const sopra = FONDO_ACQUA + MASSI_SOPRA_LETTO;
  for (const t of ctx.fiume) {
    const r = t.rientro;
    const fila = r - t.acqua; // d del bordo davanti della fila di massi
    // la massa dietro sporge di 0,6 m nei tratti vicini: nessuna fessura tra un tratto e l'altro
    scatola(
      ctx,
      q.rett(Math.max(0, t.da - 0.6), Math.min(q.lunghezza, t.a + 0.6), 0, fila - 2.2),
      FONDO,
      sopra + 0.1 + rand() * 0.5,
      'massa',
    );
    // blocchi davanti, a catena con 0,5 m di sovrapposizione
    for (let u = t.da; u < t.a - 0.5;) {
      let u1 = u + 2 + rand() * 2.5;
      if (t.a - u1 < 2) u1 = t.a;
      const davanti = fila - rand() * 2;
      const prof = 2.6 + rand() * 1.2;
      scatola(
        ctx,
        q.rett(u, u1, Math.max(0, davanti - prof), davanti),
        FONDO,
        sopra + 0.1 + rand() * 2.8,
        'masso',
      );
      u = u1 - 0.5;
    }
    ctx.occupato.push(q.rett(t.da, t.a, 0, r + 1.5));

    // canneti davanti ai massi e, più rari, sulla riva (mai sul sentiero che vi arriva)
    for (let u = t.da + 0.5; u < t.a - 0.3; u += 1.2 + rand() * 1.5) {
      const p = q.punto(u, fila + rand() * 1.2);
      ctx.canneti.push({ x: p.x, z: p.z, altezza: 1.4 + rand() });
    }
    for (let u = t.da + 1; u < t.a - 0.5; u += 4 + rand() * 4) {
      const p = q.punto(u, r - 0.3 - rand() * 0.6);
      if (lontanoDaiPercorsi(e, p.x, p.z, 2.5))
        ctx.canneti.push({ x: p.x, z: p.z, altezza: 1.2 + rand() });
    }
  }

  // riva opposta: giungla solo visiva oltre il piano d'acqua
  const x0 = l.minX - ORIZZONTE_GIUNGLA;
  const larga = l.maxX + ORIZZONTE_GIUNGLA - x0;
  const quante = Math.round((larga * 25) / 30);
  for (let k = 0; k < quante; k++) {
    const [tipo, variante] = formaLeggera(rand);
    ctx.visive.push({
      tipo,
      variante,
      x: x0 + rand() * larga,
      z: l.maxZ + LARGHEZZA_FIUME_OLTRE + 5 + rand() * 25,
      altezza: 8 + rand() * 6,
      rotazione: rand() * Math.PI * 2,
    });
  }
}

/** Genera i confini del mondo dal suo seme. */
export function generaConfini(e: Esterno): Confini {
  const profili = profiliConfini(e);
  const ctx: Ctx = {
    e,
    l: e.limiti,
    profili,
    fiume: conAcqua(e, profili.sud),
    solidi: [],
    piante: [],
    visive: [],
    occupato: [],
    tipi: new Map(),
    canneti: [],
    prossimoId: ID_CONFINI,
  };
  parete(ctx, 'nord');
  parete(ctx, 'est');
  giungla(ctx);
  fiume(ctx);
  return {
    solidi: ctx.solidi,
    piante: ctx.piante,
    visive: ctx.visive,
    occupato: ctx.occupato,
    tipi: ctx.tipi,
    canneti: ctx.canneti,
  };
}
