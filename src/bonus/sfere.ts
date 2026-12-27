// Le sfere nel mondo: raccolta lungo lo spostamento e ricomparsa. Pura, senza allocazioni per chiamata.
import type { Vec3 } from '../world/solids';
import { RICOMPARSA, type TipoBonus } from './tipi';

export interface Sfera {
  x: number;
  y: number;
  z: number;
  tipo: TipoBonus;
  /** Secondi che mancano alla ricomparsa; 0 = presente. */
  attesa: number;
}

const RAGGIO_PERSONAGGIO = 0.35;
const ALTEZZA_PERSONAGGIO = 1.8;
const RAGGIO_SFERA = 0.3;
const RAGGIO_TOCCO = RAGGIO_PERSONAGGIO + RAGGIO_SFERA;
/** Distanza orizzontale oltre la quale una sfera può ricomparire. */
const DISTANZA_RICOMPARSA = 2;
/** Attesa minima di una sfera che aspetta che il giocatore si allontani (> 0 = non presente). */
const ATTESA_MINIMA = 1e-6;

/**
 * Prende le sfere toccate dal cilindro del personaggio (piedi lungo `da` -> `a`), mettendole in `out`.
 * Le sfere prese iniziano l'attesa di ricomparsa. Restituisce quante sono.
 */
export function raccogliLungo(sfere: readonly Sfera[], da: Vec3, a: Vec3, out: Sfera[]): number {
  const dx = a.x - da.x;
  const dz = a.z - da.z;
  const dy = a.y - da.y;
  const l2 = dx * dx + dz * dz;
  let n = 0;
  for (let i = 0; i < sfere.length; i++) {
    const s = sfere[i]!;
    if (s.attesa > 0) continue;
    // intervallo di t in cui la distanza orizzontale dal centro è entro RAGGIO_TOCCO
    const px = da.x - s.x;
    const pz = da.z - s.z;
    let t0 = 0;
    let t1 = 1;
    if (l2 < 1e-12) {
      if (px * px + pz * pz > RAGGIO_TOCCO * RAGGIO_TOCCO) continue;
    } else {
      const b = px * dx + pz * dz;
      const c = px * px + pz * pz - RAGGIO_TOCCO * RAGGIO_TOCCO;
      const disc = b * b - l2 * c;
      if (disc < 0) continue;
      const r = Math.sqrt(disc);
      t0 = Math.max(0, (-b - r) / l2);
      t1 = Math.min(1, (-b + r) / l2);
      if (t0 > t1) continue;
    }
    // intervallo di t in cui i piedi stanno tra sy - altezza - r e sy + r
    const bassa = s.y - ALTEZZA_PERSONAGGIO - RAGGIO_SFERA;
    const alta = s.y + RAGGIO_SFERA;
    if (Math.abs(dy) < 1e-9) {
      if (da.y < bassa || da.y > alta) continue;
    } else {
      const u0 = (bassa - da.y) / dy;
      const u1 = (alta - da.y) / dy;
      t0 = Math.max(t0, Math.min(u0, u1));
      t1 = Math.min(t1, Math.max(u0, u1));
      if (t0 > t1) continue;
    }
    s.attesa = RICOMPARSA;
    out[n++] = s;
  }
  return n;
}

/** Fa scorrere l'attesa; una sfera ricompare solo se il giocatore è a più di 2 m in orizzontale. */
export function tickSfere(sfere: readonly Sfera[], dt: number, giocatore: Vec3): void {
  for (let i = 0; i < sfere.length; i++) {
    const s = sfere[i]!;
    if (s.attesa <= 0) continue;
    s.attesa = Math.max(ATTESA_MINIMA, s.attesa - dt);
    if (s.attesa > ATTESA_MINIMA) continue;
    const dx = giocatore.x - s.x;
    const dz = giocatore.z - s.z;
    if (dx * dx + dz * dz > DISTANZA_RICOMPARSA * DISTANZA_RICOMPARSA) s.attesa = 0;
  }
}
