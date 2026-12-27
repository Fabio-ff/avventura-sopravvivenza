// Raggiungibilità sulle scatole: da dove si parte si va ovunque, ma si torna indietro?
// Pura, senza three. Modello semplice: una griglia di celle da 0,5 m, ognuna con la quota della
// scatola più alta che copre il suo centro; si sale di al più `salto`, si scende di quanto si vuole.
// Il corpo ha raggio 0,35 m: si entra in una cella solo se nel suo cerchio non c'è nessuna scatola
// più alta del salto sopra la quota più alta tra la cella di partenza e quella di arrivo (un tronco
// largo meno di 0,7 m dal vicino chiude il varco; un gradino basso no).
import type { Punto } from './esterno';
import type { Solid, Vec3 } from './solids';
import type { Rettangolo } from './vegetazione';

/** Lato di una cella, in metri. */
export const CELLA_RAGGIUNGIBILE = 0.5;
/** Le scatole che cominciano più in alto di così stanno sopra la testa: non fanno da suolo. */
const ALTEZZA_LIBERA = 1.8;
/** Raggio del corpo e dislivello che si supera camminando (come `PLAYER_RADIUS` e `STEP_HEIGHT`). */
const RAGGIO_CORPO = 0.35;
const GRADINO = 0.35;
const EPS = 1e-6;

interface Mondo {
  nx: number;
  nz: number;
  /** Quota della scatola più alta sul centro della cella (-Infinity: vuoto). */
  quota: Float32Array;
  /** Quota della scatola più alta entro il raggio del corpo dal centro della cella. */
  ingombro: Float32Array;
  inizio: number;
}

function costruisci(solids: readonly Solid[], limiti: Rettangolo, partenza: Vec3): Mondo | null {
  const c = CELLA_RAGGIUNGIBILE;
  const nx = Math.ceil((limiti.maxX - limiti.minX) / c);
  const nz = Math.ceil((limiti.maxZ - limiti.minZ) / c);
  const quota = new Float32Array(nx * nz).fill(-Infinity);
  const ingombro = new Float32Array(nx * nz).fill(-Infinity);
  const centro = (i: number, min: number): number => min + (i + 0.5) * c;
  for (const s of solids) {
    if (s.kind === 'pericolo' || s.min.y >= ALTEZZA_LIBERA) continue;
    const i0 = Math.max(0, Math.ceil((s.min.x - RAGGIO_CORPO - limiti.minX) / c - 0.5));
    const i1 = Math.min(nx - 1, Math.floor((s.max.x + RAGGIO_CORPO - limiti.minX) / c - 0.5));
    const j0 = Math.max(0, Math.ceil((s.min.z - RAGGIO_CORPO - limiti.minZ) / c - 0.5));
    const j1 = Math.min(nz - 1, Math.floor((s.max.z + RAGGIO_CORPO - limiti.minZ) / c - 0.5));
    for (let i = i0; i <= i1; i++) {
      const x = centro(i, limiti.minX);
      const dx = Math.max(s.min.x - x, 0, x - s.max.x);
      for (let j = j0; j <= j1; j++) {
        const z = centro(j, limiti.minZ);
        const dz = Math.max(s.min.z - z, 0, z - s.max.z);
        if (dx * dx + dz * dz > RAGGIO_CORPO * RAGGIO_CORPO) continue;
        const k = i * nz + j;
        if (s.max.y > ingombro[k]!) ingombro[k] = s.max.y;
        if (dx === 0 && dz === 0 && s.max.y > quota[k]!) quota[k] = s.max.y;
      }
    }
  }
  const si = Math.floor((partenza.x - limiti.minX) / c);
  const sj = Math.floor((partenza.z - limiti.minZ) / c);
  if (si < 0 || si >= nx || sj < 0 || sj >= nz) return null;
  const inizio = si * nz + sj;
  if (quota[inizio] === -Infinity) return null;
  return { nx, nz, quota, ingombro, inizio };
}

/** Si può andare dalla cella `da` alla cella `a` (vicine)? */
function passo(m: Mondo, da: number, a: number, salto: number): boolean {
  const qa = m.quota[a]!;
  const qd = m.quota[da]!;
  if (qa === -Infinity || qd === -Infinity) return false;
  if (qa - qd > salto + EPS) return false;
  // il corpo deve starci: niente di troppo alto, attorno, per il salto (un gradino o un muretto
  // più basso del salto non impedisce di stare lì: ci si sale)
  return m.ingombro[a]! <= Math.max(qa, qd) + Math.max(salto, GRADINO) + EPS;
}

/** Visita da `inizio`: in avanti (da k a n) o all'indietro (chi può andare da n a k). */
function visita(m: Mondo, salto: number, indietro: boolean): Uint8Array {
  const { nx, nz } = m;
  const visto = new Uint8Array(nx * nz);
  const coda = new Int32Array(nx * nz);
  let testa = 0;
  let fine = 0;
  visto[m.inizio] = 1;
  coda[fine++] = m.inizio;
  while (testa < fine) {
    const k = coda[testa++]!;
    const i = Math.floor(k / nz);
    const j = k - i * nz;
    for (let d = 0; d < 4; d++) {
      const ni = d === 0 ? i - 1 : d === 1 ? i + 1 : i;
      const nj = d === 2 ? j - 1 : d === 3 ? j + 1 : j;
      if (ni < 0 || ni >= nx || nj < 0 || nj >= nz) continue;
      const n = ni * nz + nj;
      if (visto[n]) continue;
      if (!(indietro ? passo(m, n, k, salto) : passo(m, k, n, salto))) continue;
      visto[n] = 1;
      coda[fine++] = n;
    }
  }
  return visto;
}

function centri(m: Mondo, limiti: Rettangolo, scelta: (k: number) => boolean): Punto[] {
  const c = CELLA_RAGGIUNGIBILE;
  const out: Punto[] = [];
  for (let k = 0; k < m.nx * m.nz; k++) {
    if (!scelta(k)) continue;
    const i = Math.floor(k / m.nz);
    out.push({ x: limiti.minX + (i + 0.5) * c, z: limiti.minZ + (k - i * m.nz + 0.5) * c });
  }
  return out;
}

/** Centri delle celle in cui si arriva da `partenza` con salti fino a `salto` metri. */
export function celleRaggiungibili(
  solids: readonly Solid[],
  limiti: Rettangolo,
  partenza: Vec3,
  salto: number,
): Punto[] {
  const m = costruisci(solids, limiti, partenza);
  if (!m) return [];
  const avanti = visita(m, salto, false);
  return centri(m, limiti, (k) => avanti[k] === 1);
}

/** Come `celleRaggiungibili`, con in più la quota `y` della cella (la scatola più alta sul suo centro). */
export function celleRaggiungibiliQuota(
  solids: readonly Solid[],
  limiti: Rettangolo,
  partenza: Vec3,
  salto: number,
): { x: number; y: number; z: number }[] {
  const m = costruisci(solids, limiti, partenza);
  if (!m) return [];
  const avanti = visita(m, salto, false);
  const out: { x: number; y: number; z: number }[] = [];
  const c = CELLA_RAGGIUNGIBILE;
  for (let k = 0; k < m.nx * m.nz; k++) {
    if (avanti[k] !== 1) continue;
    const i = Math.floor(k / m.nz);
    out.push({
      x: limiti.minX + (i + 0.5) * c,
      y: m.quota[k]!,
      z: limiti.minZ + (k - i * m.nz + 0.5) * c,
    });
  }
  return out;
}

/** Ricerca a tabella: il punto (x, z) cade in una delle celle date (da 0,5 m)? */
export function insiemeCelle(
  punti: readonly Punto[],
  limiti: Rettangolo,
): (x: number, z: number) => boolean {
  const c = CELLA_RAGGIUNGIBILE;
  const nx = Math.ceil((limiti.maxX - limiti.minX) / c);
  const nz = Math.ceil((limiti.maxZ - limiti.minZ) / c);
  const tabella = new Uint8Array(nx * nz);
  const indice = (x: number, z: number): number => {
    const i = Math.floor((x - limiti.minX) / c);
    const j = Math.floor((z - limiti.minZ) / c);
    return i < 0 || i >= nx || j < 0 || j >= nz ? -1 : i * nz + j;
  };
  for (const p of punti) {
    const k = indice(p.x, p.z);
    if (k >= 0) tabella[k] = 1;
  }
  return (x, z) => {
    const k = indice(x, z);
    return k >= 0 && tabella[k] === 1;
  };
}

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
  const m = costruisci(solids, limiti, partenza);
  if (!m) return [];
  const avanti = visita(m, salto, false);
  const ritorno = visita(m, salto, true);
  // una cella dove il corpo non ci sta (si arriva solo cadendo da una scatola alta accanto) non è un
  // posto in cui si resta: non conta come sacca
  const ciSta = (k: number): boolean =>
    m.ingombro[k]! <= m.quota[k]! + Math.max(salto, GRADINO) + EPS;
  return centri(m, limiti, (k) => avanti[k] === 1 && ritorno[k] !== 1 && ciSta(k));
}
