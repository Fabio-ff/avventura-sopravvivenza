// Salvataggio della collezione in `sessionStorage`: il menu "Personaggi" ricarica la pagina e senza
// questo la collezione si perderebbe. Vale finché la scheda è aperta. Si salva solo la conta, non il
// potere attivo. Pura: l'archivio arriva da fuori (nei test è finto), nessun DOM.
import type { Collezione } from './collezione';
import { ORDINE_TIPI } from './tipi';

export const CHIAVE_COLLEZIONE = 'avventura.collezione';

/** Il minimo di `Storage` che serve. */
export interface Archivio {
  getItem(chiave: string): string | null;
  setItem(chiave: string, valore: string): void;
}

/** Rilegge la conta e sceglie il primo tipo che si ha. Dati assenti o rovinati: non cambia nulla. */
export function ripristinaCollezione(c: Collezione, archivio: Archivio | null): void {
  if (!archivio) return;
  try {
    const grezzo = archivio.getItem(CHIAVE_COLLEZIONE);
    if (grezzo === null) return;
    const dati: unknown = JSON.parse(grezzo);
    if (typeof dati !== 'object' || dati === null || Array.isArray(dati)) return;
    for (const tipo of ORDINE_TIPI) {
      const n = (dati as Record<string, unknown>)[tipo];
      if (typeof n === 'number' && Number.isInteger(n) && n > 0) c.conta[tipo] = Math.min(n, 9999);
    }
    c.scelto = ORDINE_TIPI.find((t) => c.conta[t] > 0) ?? null;
  } catch {
    // archivio non disponibile o dati illeggibili: si parte da zero
  }
}

/**
 * Se la conta è cambiata da `ultima` (un numero per tipo, nell'ordine di `ORDINE_TIPI`) la scrive
 * nell'archivio e aggiorna `ultima`. Nessuna allocazione se non cambia nulla: va chiamata a ogni fotogramma.
 */
export function salvaSeCambiata(
  archivio: Archivio | null,
  c: Collezione,
  ultima: number[],
): boolean {
  let cambiata = false;
  for (let i = 0; i < ORDINE_TIPI.length; i++) {
    const n = c.conta[ORDINE_TIPI[i]!];
    if (n !== ultima[i]) {
      ultima[i] = n;
      cambiata = true;
    }
  }
  if (!cambiata || !archivio) return false;
  try {
    archivio.setItem(CHIAVE_COLLEZIONE, JSON.stringify(c.conta));
    return true;
  } catch {
    return false;
  }
}

/** `sessionStorage` se c'è e si può usare (può lanciare con i cookie bloccati), altrimenti null. */
export function archivioSessione(): Archivio | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}
