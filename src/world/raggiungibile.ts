// Raggiungibilità sulle scatole: da dove si parte si va ovunque, ma si torna indietro?
// Pura, senza three. Modello semplice: una griglia di celle da 0,5 m, ognuna con la quota della
// scatola più alta che la copre; si sale di al più `salto`, si scende di quanto si vuole.
import type { Punto } from './esterno';
import type { Solid, Vec3 } from './solids';
import type { Rettangolo } from './vegetazione';

/** Lato di una cella, in metri. */
export const CELLA_RAGGIUNGIBILE = 0.5;
/** Le scatole che cominciano più in alto di così stanno sopra la testa: non fanno da suolo. */
const ALTEZZA_LIBERA = 1.8;

/**
 * Celle (centri) in cui si arriva da `partenza` e da cui non si torna a `partenza`, tenendo conto
 * solo di salti fino a `salto` metri. Le celle senza alcuna scatola sono vuoti: non si cammina lì
 * e non contano. I `pericolo` e le scatole sopra la testa non fanno da suolo.
 */
export function celleSenzaRitorno(
  solids: readonly Solid[],
  limiti: Rettangolo,
  partenza: Vec3,
  salto: number,
): Punto[] {
  const c = CELLA_RAGGIUNGIBILE;
  const nx = Math.ceil((limiti.maxX - limiti.minX) / c);
  const nz = Math.ceil((limiti.maxZ - limiti.minZ) / c);
  const quota = new Float32Array(nx * nz).fill(-Infinity);
  for (const s of solids) {
    if (s.kind === 'pericolo' || s.min.y >= ALTEZZA_LIBERA) continue;
    const i0 = Math.max(0, Math.ceil((s.min.x - limiti.minX) / c - 0.5));
    const i1 = Math.min(nx - 1, Math.floor((s.max.x - limiti.minX) / c - 0.5));
    const j0 = Math.max(0, Math.ceil((s.min.z - limiti.minZ) / c - 0.5));
    const j1 = Math.min(nz - 1, Math.floor((s.max.z - limiti.minZ) / c - 0.5));
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const k = i * nz + j;
        if (s.max.y > quota[k]!) quota[k] = s.max.y;
      }
  }
  const si = Math.floor((partenza.x - limiti.minX) / c);
  const sj = Math.floor((partenza.z - limiti.minZ) / c);
  if (si < 0 || si >= nx || sj < 0 || sj >= nz) return [];
  const inizio = si * nz + sj;
  if (quota[inizio] === -Infinity) return [];

  const EPS = 1e-6;
  const coda = new Int32Array(nx * nz);
  /** Visita da `inizio`: in avanti (si sale di al più `salto`) o all'indietro (chi può salire fin qui). */
  const visita = (indietro: boolean): Uint8Array => {
    const visto = new Uint8Array(nx * nz);
    let testa = 0;
    let fine = 0;
    visto[inizio] = 1;
    coda[fine++] = inizio;
    while (testa < fine) {
      const k = coda[testa++]!;
      const i = Math.floor(k / nz);
      const j = k - i * nz;
      for (let d = 0; d < 4; d++) {
        const ni = d === 0 ? i - 1 : d === 1 ? i + 1 : i;
        const nj = d === 2 ? j - 1 : d === 3 ? j + 1 : j;
        if (ni < 0 || ni >= nx || nj < 0 || nj >= nz) continue;
        const n = ni * nz + nj;
        if (visto[n] || quota[n] === -Infinity) continue;
        // in avanti: da k a n; all'indietro: da n a k (n deve poter salire fino a k)
        const dislivello = indietro ? quota[k]! - quota[n]! : quota[n]! - quota[k]!;
        if (dislivello > salto + EPS) continue;
        visto[n] = 1;
        coda[fine++] = n;
      }
    }
    return visto;
  };
  const avanti = visita(false);
  const ritorno = visita(true);
  const out: Punto[] = [];
  for (let k = 0; k < nx * nz; k++) {
    if (!avanti[k] || ritorno[k]) continue;
    const i = Math.floor(k / nz);
    out.push({ x: limiti.minX + (i + 0.5) * c, z: limiti.minZ + (k - i * nz + 0.5) * c });
  }
  return out;
}
