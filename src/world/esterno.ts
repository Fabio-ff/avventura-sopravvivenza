// L'esterno della palestra: limiti del mondo, suolo solido e muri di sicurezza. Puro, senza three.
import { rettangoliFiume } from './confini';
import { box, type Solid, type Vec3 } from './solids';
import type { Rettangolo } from './vegetazione';

export interface Punto {
  x: number;
  z: number;
}
export interface Radura extends Punto {
  raggio: number;
}
export interface Acqua {
  nome: string;
  rettangoli: Rettangolo[];
}
export interface Esterno {
  limiti: Rettangolo;
  /** Rettangoli della palestra (sala e corridoio): lì non si genera né suolo né foresta. */
  impronta: Rettangolo[];
  seme: number;
  alberi: number;
  rocce: number;
  radure: Radura[];
  sentieri: Punto[][];
  acque: Acqua[];
}

/** Id riservati alle scatole generate: i muri di sicurezza 9001–9004, suolo e letti delle acque da 9100. */
export const ID_SICUREZZA = 9001;
export const ID_SUOLO = 9100;

/** Massimo di alberi e rocce: oltre, gli id della foresta (da 100000) toccherebbero quelli dei confini (120000). */
export const MAX_PIANTE = 20000;
/** Nome riservato dell'acqua del grande fiume a sud, aggiunta da `validateEsterno`. */
export const NOME_FIUME = 'fiume';

const SPESSORE_SUOLO = 1;
/** Quota del letto delle acque basse (si entra e si esce camminando: STEP_HEIGHT è 0,35). */
export const QUOTA_LETTO = -0.3;
const SPESSORE_SICUREZZA = 2;
const QUOTA_SICUREZZA = 12;

function num(v: unknown, ctx: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${ctx}: non è un numero`);
  return v;
}

function rettangolo(v: unknown, ctx: string): Rettangolo {
  if (typeof v !== 'object' || v === null) throw new Error(`${ctx}: manca il rettangolo`);
  const o = v as Record<string, unknown>;
  const r = {
    minX: num(o.minX, `${ctx}: "minX"`),
    maxX: num(o.maxX, `${ctx}: "maxX"`),
    minZ: num(o.minZ, `${ctx}: "minZ"`),
    maxZ: num(o.maxZ, `${ctx}: "maxZ"`),
  };
  if (r.minX >= r.maxX || r.minZ >= r.maxZ)
    throw new Error(`${ctx}: il minimo deve essere minore del massimo`);
  return r;
}

function punto(v: unknown, ctx: string): Punto {
  if (typeof v !== 'object' || v === null) throw new Error(`${ctx}: manca il punto`);
  const o = v as Record<string, unknown>;
  return { x: num(o.x, `${ctx}: "x"`), z: num(o.z, `${ctx}: "z"`) };
}

function contiene(r: Rettangolo, p: Punto): boolean {
  return p.x >= r.minX && p.x <= r.maxX && p.z >= r.minZ && p.z <= r.maxZ;
}

function contieneRett(g: Rettangolo, r: Rettangolo): boolean {
  return r.minX >= g.minX && r.maxX <= g.maxX && r.minZ >= g.minZ && r.maxZ <= g.maxZ;
}

/** Due rettangoli si sovrappongono o si toccano (anche solo lungo un bordo o in un angolo). */
function tocca(a: Rettangolo, b: Rettangolo): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minZ <= b.maxZ && a.maxZ >= b.minZ;
}

function conteggio(v: unknown, nome: string): number {
  const n = num(v, `Esterno: "${nome}"`);
  if (!Number.isInteger(n) || n < 0)
    throw new Error(`Esterno: "${nome}" deve essere un intero non negativo`);
  return n;
}

function lista(v: unknown, nome: string): unknown[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new Error(`Esterno: "${nome}" deve essere una lista`);
  return v;
}

/** Valida a mano la sezione `esterno` del livello; errore chiaro in italiano. */
export function validateEsterno(raw: unknown, partenza: Vec3): Esterno {
  if (typeof raw !== 'object' || raw === null) throw new Error('Esterno: non è un oggetto');
  const o = raw as Record<string, unknown>;
  const limiti = rettangolo(o.limiti, 'Esterno: "limiti"');
  const impronta = lista(o.impronta, 'impronta').map((r, i) =>
    rettangolo(r, `Esterno: "impronta" #${i}`),
  );
  if (impronta.length === 0) throw new Error('Esterno: "impronta" deve avere almeno un rettangolo');
  if (!impronta.every((r) => contieneRett(limiti, r)))
    throw new Error("Esterno: i limiti devono contenere l'impronta della palestra");
  if (!impronta.some((r) => contiene(r, partenza)))
    throw new Error("Esterno: l'impronta deve contenere il punto di partenza");
  const seme = num(o.seme, 'Esterno: "seme"');
  const alberi = conteggio(o.alberi, 'alberi');
  const rocce = conteggio(o.rocce, 'rocce');
  // gli id della foresta partono da 100000 e quelli delle piante dei confini da 120000
  if (alberi + rocce > MAX_PIANTE)
    throw new Error(`Esterno: alberi e rocce insieme non possono superare ${MAX_PIANTE}`);
  const radure = lista(o.radure, 'radure').map((r, i): Radura => {
    const p = punto(r, `Esterno: radura #${i}`);
    const raggio = num((r as Record<string, unknown>).raggio, `Esterno: radura #${i}: "raggio"`);
    if (raggio <= 0) throw new Error(`Esterno: il raggio della radura #${i} deve essere positivo`);
    return { ...p, raggio };
  });
  const sentieri = lista(o.sentieri, 'sentieri').map((s, i) => {
    if (!Array.isArray(s) || s.length < 2)
      throw new Error(`Esterno: il sentiero #${i} deve avere almeno due punti`);
    return s.map((p, j) => punto(p, `Esterno: sentiero #${i}, punto ${j}`));
  });
  const acque = lista(o.acque, 'acque').map((a, i): Acqua => {
    if (typeof a !== 'object' || a === null)
      throw new Error(`Esterno: acqua #${i}: non è un oggetto`);
    const ao = a as Record<string, unknown>;
    const nome = typeof ao.nome === 'string' ? ao.nome : `acqua ${i}`;
    const rettangoli = lista(ao.rettangoli, 'rettangoli').map((r, j) =>
      rettangolo(r, `Esterno: acqua "${nome}", rettangolo ${j}`),
    );
    if (!rettangoli.every((r) => contieneRett(limiti, r)))
      throw new Error(`Esterno: l'acqua "${nome}" esce dai limiti`);
    if (nome === NOME_FIUME)
      throw new Error(`Esterno: il nome "${NOME_FIUME}" è riservato al grande fiume generato`);
    // il letto a -0,3 m non deve toccare nemmeno il bordo della palestra (le sue lastre stanno a quota 0)
    if (rettangoli.some((r) => impronta.some((i) => tocca(r, i))))
      throw new Error(`Esterno: l'acqua "${nome}" tocca l'impronta della palestra`);
    return { nome, rettangoli };
  });
  const esterno: Esterno = { limiti, impronta, seme, alberi, rocce, radure, sentieri, acque };
  // il grande fiume a sud nasce dai confini: la sua acqua bassa buca il suolo come le altre acque
  esterno.acque.push({ nome: NOME_FIUME, rettangoli: rettangoliFiume(esterno) });
  return esterno;
}

/** Rettangoli che coprono `limiti` tranne i `buchi`, senza sovrapporsi (strisce verticali). */
export function rettangoliSuolo(limiti: Rettangolo, buchi: readonly Rettangolo[]): Rettangolo[] {
  const xs = new Set<number>([limiti.minX, limiti.maxX]);
  for (const b of buchi) {
    if (b.minX > limiti.minX && b.minX < limiti.maxX) xs.add(b.minX);
    if (b.maxX > limiti.minX && b.maxX < limiti.maxX) xs.add(b.maxX);
  }
  const ordinate = [...xs].sort((a, b) => a - b);
  const out: Rettangolo[] = [];
  for (let i = 0; i + 1 < ordinate.length; i++) {
    const minX = ordinate[i]!;
    const maxX = ordinate[i + 1]!;
    // intervalli z coperti dai buchi che attraversano tutta la striscia
    const coperti = buchi
      .filter((b) => b.minX <= minX && b.maxX >= maxX)
      .map((b) => [Math.max(b.minZ, limiti.minZ), Math.min(b.maxZ, limiti.maxZ)] as const)
      .filter(([a, c]) => a < c)
      .sort((p, q) => p[0] - q[0]);
    let z = limiti.minZ;
    for (const [a, c] of coperti) {
      if (a > z) out.push({ minX, maxX, minZ: z, maxZ: a });
      z = Math.max(z, c);
    }
    if (z < limiti.maxZ) out.push({ minX, maxX, minZ: z, maxZ: limiti.maxZ });
  }
  return out;
}

/** Rettangoli senza suolo: la palestra e le acque basse (che hanno il loro letto). */
export function buchiSuolo(e: Esterno): Rettangolo[] {
  return [...e.impronta, ...e.acque.flatMap((a) => a.rettangoli)];
}

/**
 * Lastre del suolo (spesse 1 m, cima a quota 0) con i buchi delle acque, poi un letto (cima a
 * −0,3 m) per ogni rettangolo d'acqua. Id da 9100.
 */
export function solidiSuolo(e: Esterno): Solid[] {
  const lastre = rettangoliSuolo(e.limiti, buchiSuolo(e)).map((r, i) =>
    box(
      ID_SUOLO + i,
      'fisso',
      { x: r.minX, y: -SPESSORE_SUOLO, z: r.minZ },
      { x: r.maxX, y: 0, z: r.maxZ },
    ),
  );
  const letti = e.acque
    .flatMap((a) => a.rettangoli)
    .map((r, i) =>
      box(
        ID_SUOLO + lastre.length + i,
        'fisso',
        { x: r.minX, y: QUOTA_LETTO - SPESSORE_SUOLO, z: r.minZ },
        { x: r.maxX, y: QUOTA_LETTO, z: r.maxZ },
      ),
    );
  return [...lastre, ...letti];
}

/** Quattro scatole invisibili spesse 2 m appena fuori dai limiti, da y −1 a y 12, id 9001–9004. */
export function muriDiSicurezza(limiti: Rettangolo): Solid[] {
  const t = SPESSORE_SICUREZZA;
  const y0 = -1;
  const y1 = QUOTA_SICUREZZA;
  return [
    // ovest e est coprono anche gli angoli
    box(
      ID_SICUREZZA,
      'fisso',
      { x: limiti.minX - t, y: y0, z: limiti.minZ - t },
      { x: limiti.minX, y: y1, z: limiti.maxZ + t },
    ),
    box(
      ID_SICUREZZA + 1,
      'fisso',
      { x: limiti.maxX, y: y0, z: limiti.minZ - t },
      { x: limiti.maxX + t, y: y1, z: limiti.maxZ + t },
    ),
    box(
      ID_SICUREZZA + 2,
      'fisso',
      { x: limiti.minX, y: y0, z: limiti.minZ - t },
      { x: limiti.maxX, y: y1, z: limiti.minZ },
    ),
    box(
      ID_SICUREZZA + 3,
      'fisso',
      { x: limiti.minX, y: y0, z: limiti.maxZ },
      { x: limiti.maxX, y: y1, z: limiti.maxZ + t },
    ),
  ];
}
