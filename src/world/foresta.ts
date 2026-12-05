// Foresta dell'esterno: alberi e rocce solidi, con radure e sentieri liberi. Pura, deterministica
// (seme del livello), senza three.
import type { Esterno } from './esterno';
import { box, type Solid } from './solids';
import {
  BASE_CHIOMA,
  distanzaDa,
  rng,
  type Piantina,
  type Rettangolo,
  type TipoPianta,
} from './vegetazione';

/** Quota (m) sotto cui non scende nessuna chioma dentro il mondo. */
export const QUOTA_MIN_CHIOMA = 5;
/** Metri liberi tra le scatole di due piante. */
export const DISTANZA_MIN_TRONCHI = 2;
export const ALTEZZA_MAX_ROCCIA = 1;

const ALTEZZA_MIN = 8;
const ALTEZZA_MAX = 14;
const FASCIA_IMPRONTA = 3;
const MEZZA_STRADA = 2.5;
const MARGINE_VIETATI = 2;
const MARGINE_LIMITI = 1;
/** Lato (m) di una zolla di disegno: piante e confini si dividono nelle stesse zolle. */
export const LATO_ZOLLA = 60;
/** Lato (m) della griglia del rumore di densità: zone fitte e rade grandi qualche decina di metri. */
const LATO_RUMORE = 45;
const CELLA_INDICE = 4;
const TENTATIVI = 400;
/** Forme dentro il mondo: niente `albero1` (il cono). */
const FORME_ALBERO: readonly [TipoPianta, number][] = [
  ['albero', 0],
  ['albero', 2],
  ['palma', 0],
  ['palma', 1],
];
/** Quota in cima e diametro-fattore delle rocce come disegnate (`forme()` in ambiente.ts), con l'affondo di 0,1 m. */
const CIMA_ROCCIA = [0.6, 0.55] as const;
const AFFONDO_ROCCIA = 0.1;

/** Mezzo lato della scatola di una pianta. */
export function mezzoLato(p: Pick<Piantina, 'tipo' | 'altezza'>): number {
  return (p.tipo === 'roccia' ? 0.7 * p.altezza : Math.max(0.6, 0.08 * p.altezza)) / 2;
}

/** Altezza della parte visibile di una roccia (diametro `d`, variante `v`). */
function altezzaRoccia(d: number, v: number): number {
  return CIMA_ROCCIA[v === 0 ? 0 : 1] * d - AFFONDO_ROCCIA;
}

function hash(ix: number, iz: number, seme: number): number {
  let h = Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iz, 0x165667b1) ^ Math.imul(seme | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Rumore di valore a bassa frequenza, 0..1, liscio. */
function rumore(x: number, z: number, seme: number): number {
  const fx = x / LATO_RUMORE;
  const fz = z / LATO_RUMORE;
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const sx = fx - ix;
  const sz = fz - iz;
  const u = sx * sx * (3 - 2 * sx);
  const v = sz * sz * (3 - 2 * sz);
  const a = hash(ix, iz, seme);
  const b = hash(ix + 1, iz, seme);
  const c = hash(ix, iz + 1, seme);
  const d = hash(ix + 1, iz + 1, seme);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Probabilità di accettare un punto: sotto 0,25 radura spontanea, sopra 0,7 bosco fitto. */
function densita(x: number, z: number, seme: number): number {
  const n = rumore(x, z, seme);
  if (n < 0.25) return 0;
  return Math.min(1, 0.08 + ((n - 0.25) / 0.45) * 0.92);
}

/** Distanza dall'asse di una spezzata. */
export function distanzaSentiero(
  s: readonly { x: number; z: number }[],
  x: number,
  z: number,
): number {
  let best = Infinity;
  for (let i = 0; i + 1 < s.length; i++) {
    const a = s[i]!;
    const b = s[i + 1]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len2));
    best = Math.min(best, Math.hypot(x - (a.x + t * dx), z - (a.z + t * dz)));
  }
  return best;
}

/** Piante e rocce dentro i limiti. `vietati`: ingombri (x, z) delle scatole dei luoghi. */
export function disponiForesta(e: Esterno, vietati: readonly Rettangolo[]): Piantina[] {
  const rand = rng(e.seme);
  const l = e.limiti;
  const acque = e.acque.flatMap((a) => a.rettangoli);
  const piazzate: Piantina[] = [];
  // indice per celle di 4 m: le scatole vicine a un punto
  const indice = new Map<number, Piantina[]>();
  const chiave = (ix: number, iz: number): number => ix * 4096 + iz;
  const cella = (v: number): number => Math.floor(v / CELLA_INDICE);

  const libero = (x: number, z: number, mezzo: number): boolean => {
    if (
      x - mezzo < l.minX + MARGINE_LIMITI ||
      x + mezzo > l.maxX - MARGINE_LIMITI ||
      z - mezzo < l.minZ + MARGINE_LIMITI ||
      z + mezzo > l.maxZ - MARGINE_LIMITI
    )
      return false;
    for (const r of e.impronta) if (distanzaDa(r, x, z) < FASCIA_IMPRONTA + mezzo) return false;
    for (const r of e.radure) if (Math.hypot(x - r.x, z - r.z) < r.raggio + mezzo) return false;
    for (const s of e.sentieri) if (distanzaSentiero(s, x, z) < MEZZA_STRADA + mezzo) return false;
    for (const r of vietati) if (distanzaDa(r, x, z) < MARGINE_VIETATI + mezzo) return false;
    for (const r of acque) if (distanzaDa(r, x, z) < mezzo + 0.5) return false;
    const cx = cella(x);
    const cz = cella(z);
    for (let i = cx - 1; i <= cx + 1; i++) {
      for (let j = cz - 1; j <= cz + 1; j++) {
        const lista = indice.get(chiave(i, j));
        if (!lista) continue;
        for (const q of lista) {
          const m = mezzoLato(q);
          const dx = Math.max(Math.abs(q.x - x) - m - mezzo, 0);
          const dz = Math.max(Math.abs(q.z - z) - m - mezzo, 0);
          if (Math.hypot(dx, dz) < DISTANZA_MIN_TRONCHI) return false;
        }
      }
    }
    return true;
  };

  const aggiungi = (p: Piantina): void => {
    piazzate.push(p);
    const k = chiave(cella(p.x), cella(p.z));
    const lista = indice.get(k);
    if (lista) lista.push(p);
    else indice.set(k, [p]);
  };

  const riempi = (n: number, rocce: boolean): void => {
    let messe = 0;
    for (let t = 0; messe < n && t < n * TENTATIVI; t++) {
      const x = l.minX + rand() * (l.maxX - l.minX);
      const z = l.minZ + rand() * (l.maxZ - l.minZ);
      const d = densita(x, z, e.seme);
      // le rocce sono più sparse e meno legate al bosco
      const p = rocce ? 0.25 + 0.75 * d : d;
      if (rand() >= p) continue;
      let pianta: Piantina;
      if (rocce) {
        const diametro = 0.8 + rand() * 0.8;
        pianta = {
          tipo: 'roccia',
          variante: Math.floor(rand() * 2),
          x,
          z,
          altezza: diametro,
          rotazione: rand() * Math.PI * 2,
        };
      } else {
        const [tipo, variante] = FORME_ALBERO[Math.floor(rand() * FORME_ALBERO.length)]!;
        const minima = Math.max(ALTEZZA_MIN, QUOTA_MIN_CHIOMA / BASE_CHIOMA[`${tipo}${variante}`]!);
        pianta = {
          tipo,
          variante,
          x,
          z,
          altezza: minima + rand() * (ALTEZZA_MAX - minima),
          rotazione: rand() * Math.PI * 2,
        };
      }
      if (!libero(x, z, mezzoLato(pianta))) continue;
      aggiungi(pianta);
      messe++;
    }
  };

  riempi(e.alberi, false);
  riempi(e.rocce, true);
  return piazzate;
}

/** Una scatola per pianta, id da `primoId` (100000 per la foresta); tronchi con `sottile: true`. */
export function solidiForesta(piante: readonly Piantina[], primoId: number = 100000): Solid[] {
  return piante.map((p, i) => {
    const m = mezzoLato(p);
    const y0 = p.quota ?? 0;
    const alta = p.tipo === 'roccia' ? altezzaRoccia(p.altezza, p.variante) : p.altezza;
    const s = box(
      primoId + i,
      'fisso',
      { x: p.x - m, y: y0, z: p.z - m },
      { x: p.x + m, y: y0 + alta, z: p.z + m },
    );
    if (p.tipo !== 'roccia') s.sottile = true;
    else s.opaco = true;
    return s;
  });
}

/** Chiave della zolla di (x, z): zolle di 60 m. */
export function zollaDi(x: number, z: number): string {
  return `${Math.floor(x / LATO_ZOLLA)},${Math.floor(z / LATO_ZOLLA)}`;
}

/** Centro (x, z) della zolla con questa chiave (quella di `zollaDi`). */
export function centroZolla(chiave: string): { x: number; z: number } {
  const [ix, iz] = chiave.split(',').map(Number) as [number, number];
  return { x: (ix + 0.5) * LATO_ZOLLA, z: (iz + 0.5) * LATO_ZOLLA };
}
