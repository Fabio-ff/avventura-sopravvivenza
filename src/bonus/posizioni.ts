// Dove stanno le sfere: generate dal seme del livello, solo in celle raggiungibili. Pura, senza three.
import type { LevelData } from '../world/build-level';
import { perimetroLivello } from '../world/build-level';
import type { Punto } from '../world/esterno';
import { celleRaggiungibiliQuota, insiemeCelle } from '../world/raggiungibile';
import type { Solid } from '../world/solids';
import { rng, type Rettangolo } from '../world/vegetazione';
import type { Sfera } from './sfere';
import { FREQUENZE, ORDINE_TIPI, type TipoBonus } from './tipi';

/** Salto più basso (il Golem): le sfere devono essere raggiungibili da tutti. */
const SALTO_MINIMO = 1.0;
const DISTANZA_MINIMA = 20;
const VICINO_PARTENZA = 30;
const VICINE_RICHIESTE = 3;
const QUOTA_SOPRA_SUOLO = 1.0;
const RAGGIO_SFERA = 0.3;
const MARGINE_FIANCO = 0.6;
const DISTANZA_SENTIERO = 2;
/** Una sfera non sta vicino a un masso spingibile: si sposterebbe e la lascerebbe contro il fianco. */
const DISTANZA_SPINGIBILI = 2;

function distSegmento(px: number, pz: number, a: Punto, b: Punto): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const l2 = dx * dx + dz * dz;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / l2));
  return Math.hypot(px - (a.x + t * dx), pz - (a.z + t * dz));
}

/** Distanza orizzontale di (x, z) dal rettangolo di una scatola (0 se dentro). */
function distScatola(s: Solid, x: number, z: number): number {
  return Math.hypot(Math.max(s.min.x - x, 0, x - s.max.x), Math.max(s.min.z - z, 0, z - s.max.z));
}

function tipoCasuale(r: () => number): TipoBonus {
  let totale = 0;
  for (const t of ORDINE_TIPI) totale += FREQUENZE[t];
  let v = r() * totale;
  for (const t of ORDINE_TIPI) {
    v -= FREQUENZE[t];
    if (v < 0) return t;
  }
  return ORDINE_TIPI[ORDINE_TIPI.length - 1]!;
}

function limitiDi(level: LevelData): Rettangolo {
  return level.esterno?.limiti ?? perimetroLivello(level);
}

/** Errore in italiano se una sfera fissa non sta in una cella raggiungibile (salto 1,0 m). */
export function controllaSfereFisse(level: LevelData, solids: readonly Solid[]): void {
  const fisse = level.bonus ?? [];
  if (fisse.length === 0) return;
  const limiti = limitiDi(level);
  const raggiungibile = insiemeCelle(
    celleRaggiungibiliQuota(solids, limiti, level.partenza, SALTO_MINIMO),
    limiti,
  );
  fisse.forEach((b, i) => {
    if (!raggiungibile(b.x, b.z))
      throw new Error(
        `Bonus fisso #${i} (${b.tipo}) in (${b.x}, ${b.z}): non sta in una cella raggiungibile`,
      );
  });
}

/**
 * Le sfere del livello: circa `totale` generate dal seme (almeno 3 entro 30 m dalla partenza, 20 m
 * l'una dall'altra) più le fisse di `level.bonus`. Deterministica.
 */
export function generaSfere(level: LevelData, solids: readonly Solid[], totale = 40): Sfera[] {
  controllaSfereFisse(level, solids);
  const limiti = limitiDi(level);
  const celle = celleRaggiungibiliQuota(solids, limiti, level.partenza, SALTO_MINIMO);
  const radure = level.esterno?.radure ?? [];
  const sentieri = level.esterno?.sentieri ?? [];
  const tetti = level.scatole.filter((b) => b.id < 9000 && b.tipo === 'fisso');
  const r = rng((level.esterno?.seme ?? 1) ^ 0xb0b05);

  // rimescolata deterministica (Fisher-Yates) delle celle
  for (let i = celle.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    const t = celle[i]!;
    celle[i] = celle[j]!;
    celle[j] = t;
  }

  const sulTetto = (x: number, y: number, z: number): boolean =>
    tetti.some(
      (b) =>
        Math.abs(b.posizione.y + b.dimensioni.y / 2 - y) < 1e-3 &&
        Math.abs(x - b.posizione.x) <= b.dimensioni.x / 2 &&
        Math.abs(z - b.posizione.z) <= b.dimensioni.z / 2,
    );
  const inLuogo = (x: number, y: number, z: number): boolean => {
    if (radure.some((q) => Math.hypot(x - q.x, z - q.z) <= q.raggio)) return true;
    for (const sentiero of sentieri)
      for (let i = 0; i + 1 < sentiero.length; i++)
        if (distSegmento(x, z, sentiero[i]!, sentiero[i + 1]!) <= DISTANZA_SENTIERO) return true;
    return sulTetto(x, y, z);
  };
  // fuori da ogni scatola più alta del suolo della cella, a 0,6 m dal fianco (alla quota della sfera)
  const libera = (x: number, y: number, z: number): boolean => {
    const sy = y + QUOTA_SOPRA_SUOLO;
    for (const s of solids) {
      if (s.max.y <= y + 0.05) continue;
      if (s.min.y >= sy + RAGGIO_SFERA || s.max.y <= sy - RAGGIO_SFERA) continue;
      if (distScatola(s, x, z) < MARGINE_FIANCO) return false;
    }
    return true;
  };

  const spingibili = solids.filter((s) => s.kind === 'spingibile');
  const lontanoDaiMassi = (x: number, z: number): boolean =>
    spingibili.every((s) => distScatola(s, x, z) >= DISTANZA_SPINGIBILI);

  const sfere: Sfera[] = [];
  const lontana = (x: number, z: number): boolean =>
    sfere.every((s) => Math.hypot(s.x - x, s.z - z) >= DISTANZA_MINIMA);
  const prova = (c: { x: number; y: number; z: number }): boolean => {
    if (
      !lontana(c.x, c.z) ||
      !lontanoDaiMassi(c.x, c.z) ||
      !inLuogo(c.x, c.y, c.z) ||
      !libera(c.x, c.y, c.z)
    )
      return false;
    sfere.push({
      x: c.x,
      y: c.y + QUOTA_SOPRA_SUOLO,
      z: c.z,
      tipo: tipoCasuale(r),
      attesa: 0,
    });
    return true;
  };

  // prima quelle vicine alla partenza
  const p = level.partenza;
  for (const c of celle) {
    if (sfere.length >= VICINE_RICHIESTE) break;
    if (Math.hypot(c.x - p.x, c.z - p.z) <= VICINO_PARTENZA) prova(c);
  }
  for (const c of celle) {
    if (sfere.length >= totale) break;
    prova(c);
  }
  for (const b of level.bonus ?? []) sfere.push({ ...b, attesa: 0 });
  return sfere;
}
