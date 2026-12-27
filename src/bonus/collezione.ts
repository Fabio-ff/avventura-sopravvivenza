// La collezione dei bonus raccolti, la scelta e il potere attivo (uno alla volta). Pura.
import { DURATE, ORDINE_TIPI, type TipoAttivo, type TipoBonus } from './tipi';

export interface Collezione {
  conta: Record<TipoBonus, number>;
  scelto: TipoBonus | null;
  attivo: { tipo: TipoAttivo; resta: number; durata: number } | null;
}

export type Uso =
  | { esito: 'attivato'; tipo: TipoAttivo; daSorpresa: boolean }
  | { esito: 'occupato' }
  | { esito: 'vuoto' };

/** I cinque tipi che la sorpresa può diventare, nell'ordine della collezione. */
const ATTIVI: readonly TipoAttivo[] = ORDINE_TIPI.filter((t): t is TipoAttivo => t !== 'sorpresa');

export function createCollezione(): Collezione {
  return {
    conta: { turbo: 0, salto: 0, sorpresa: 0, mappa: 0, immunita: 0, volo: 0 },
    scelto: null,
    attivo: null,
  };
}

/** Aggiunge un bonus; se non c'è nulla di scelto, sceglie quello raccolto. */
export function raccogli(c: Collezione, tipo: TipoBonus): void {
  c.conta[tipo]++;
  if (c.scelto === null) c.scelto = tipo;
}

/** Passa al tipo successivo (1) o precedente (-1) che si ha; senza nulla da scegliere non cambia. */
export function scegli(c: Collezione, dir: 1 | -1): void {
  const n = ORDINE_TIPI.length;
  const da = c.scelto === null ? (dir === 1 ? -1 : 0) : ORDINE_TIPI.indexOf(c.scelto);
  for (let i = 1; i <= n; i++) {
    const t = ORDINE_TIPI[(((da + dir * i) % n) + n) % n]!;
    if (c.conta[t] > 0) {
      c.scelto = t;
      return;
    }
  }
}

/** Sceglie direttamente un tipo (clic, tasti 1-6); ignorato se non se ne ha. */
export function scegliTipo(c: Collezione, tipo: TipoBonus): void {
  if (c.conta[tipo] > 0) c.scelto = tipo;
}

/** Usa il bonus scelto: uno solo alla volta, mai mentre un potere è attivo. */
export function usa(c: Collezione, rng: () => number): Uso {
  if (c.attivo) return { esito: 'occupato' };
  const scelto = c.scelto;
  if (scelto === null || c.conta[scelto] <= 0) return { esito: 'vuoto' };
  c.conta[scelto]--;
  const daSorpresa = scelto === 'sorpresa';
  const tipo: TipoAttivo = daSorpresa
    ? ATTIVI[Math.min(ATTIVI.length - 1, Math.floor(rng() * ATTIVI.length))]!
    : (scelto as TipoAttivo);
  c.attivo = { tipo, resta: DURATE[tipo], durata: DURATE[tipo] };
  // finita la conta, la scelta passa al successivo che si ha (o a nessuno)
  if (c.conta[scelto] === 0) {
    c.scelto = null;
    scegliDa(c, scelto);
  }
  return { esito: 'attivato', tipo, daSorpresa };
}

function scegliDa(c: Collezione, da: TipoBonus): void {
  const n = ORDINE_TIPI.length;
  const i0 = ORDINE_TIPI.indexOf(da);
  for (let i = 1; i < n; i++) {
    const t = ORDINE_TIPI[(i0 + i) % n]!;
    if (c.conta[t] > 0) {
      c.scelto = t;
      return;
    }
  }
}

/** Fa scorrere il tempo del potere; restituisce il tipo appena finito. */
export function tickCollezione(c: Collezione, dt: number): TipoAttivo | null {
  const a = c.attivo;
  if (!a) return null;
  a.resta -= dt;
  if (a.resta > 0) return null;
  c.attivo = null;
  return a.tipo;
}

/** Ferma il potere attivo ("Riprova!", cambio di personaggio). La collezione resta. */
export function interrompi(c: Collezione): void {
  c.attivo = null;
}
