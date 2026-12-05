// Griglia spaziale sulle scatole fisse: dà le scatole vicine a un punto senza allocare.
// Pura, nessuna dipendenza da three.
import type { Solid } from './solids';

export interface Griglia {
  /** Riempie `out` con le scatole fisse entro `raggio` da (x, z), nell'ordine della lista d'origine. */
  vicini(x: number, z: number, raggio: number, out: Solid[]): Solid[];
}

/** Lato predefinito di una cella, in metri. */
export const CELLA = 8;
/** Raggio (m) attorno al giocatore: copre corpo, camera a 4,5 m e raggi della camera. */
export const RAGGIO_VICINI = 16;

/** Griglia sulle `fissi`; ogni cella elenca gli indici delle scatole che la toccano, in ordine. */
export function createGriglia(fissi: readonly Solid[], cella: number = CELLA): Griglia {
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const s of fissi) {
    minX = Math.min(minX, s.min.x);
    minZ = Math.min(minZ, s.min.z);
    maxX = Math.max(maxX, s.max.x);
    maxZ = Math.max(maxZ, s.max.z);
  }
  const nx = fissi.length === 0 ? 1 : Math.max(1, Math.ceil((maxX - minX) / cella));
  const nz = fissi.length === 0 ? 1 : Math.max(1, Math.ceil((maxZ - minZ) / cella));
  const celle: number[][] = Array.from({ length: nx * nz }, () => []);
  const indice = (v: number, origine: number, n: number): number =>
    Math.min(n - 1, Math.max(0, Math.floor((v - origine) / cella)));
  fissi.forEach((s, i) => {
    const x1 = indice(s.max.x, minX, nx);
    const z1 = indice(s.max.z, minZ, nz);
    for (let cx = indice(s.min.x, minX, nx); cx <= x1; cx++)
      for (let cz = indice(s.min.z, minZ, nz); cz <= z1; cz++) celle[cx * nz + cz]!.push(i);
  });
  // Un timbro per scatola evita i doppioni; il buffer è riusato a ogni chiamata.
  const timbri = new Uint32Array(fissi.length);
  let giro = 0;
  const trovati: number[] = [];

  return {
    vicini(x, z, raggio, out) {
      giro++;
      trovati.length = 0;
      const x1 = indice(x + raggio, minX, nx);
      const z1 = indice(z + raggio, minZ, nz);
      for (let cx = indice(x - raggio, minX, nx); cx <= x1; cx++) {
        for (let cz = indice(z - raggio, minZ, nz); cz <= z1; cz++) {
          const lista = celle[cx * nz + cz]!;
          for (let k = 0; k < lista.length; k++) {
            const i = lista[k]!;
            if (timbri[i] === giro) continue;
            timbri[i] = giro;
            const s = fissi[i]!;
            const dx = Math.max(s.min.x - x, 0, x - s.max.x);
            const dz = Math.max(s.min.z - z, 0, z - s.max.z);
            if (dx * dx + dz * dz > raggio * raggio) continue;
            // inserimento ordinato: pochi elementi, nessuna allocazione
            let j = trovati.length;
            trovati.push(i);
            while (j > 0 && trovati[j - 1]! > i) {
              trovati[j] = trovati[j - 1]!;
              j--;
            }
            trovati[j] = i;
          }
        }
      }
      out.length = trovati.length;
      for (let k = 0; k < trovati.length; k++) out[k] = fissi[trovati[k]!]!;
      return out;
    },
  };
}

/**
 * Scatole da usare a questo passo: le fisse vicino a `p` (anche dopo un teletrasporto: si ricalcola
 * a ogni chiamata) e in coda le mobili. Riempie e restituisce `out`.
 */
export function solidiVicini(
  griglia: Griglia,
  mobili: readonly Solid[],
  p: { x: number; z: number },
  out: Solid[],
): Solid[] {
  griglia.vicini(p.x, p.z, RAGGIO_VICINI, out);
  for (let i = 0; i < mobili.length; i++) out.push(mobili[i]!);
  return out;
}
