// Geometria della mappa: dal mondo ai pixel del canvas di tutto il mondo e finestra attorno al giocatore.
// Pura, senza DOM. Nord in alto: la coordinata z cresce verso il basso, come sul canvas.
import type { Rettangolo } from '../world/vegetazione';

/** Pixel del canvas fuori schermo per ogni metro del mondo. */
export const PX_PER_METRO = 2;
/** Metri di lato dell'area mostrata. */
export const LATO_METRI = 160;

export function mondoInPixel(x: number, z: number, limiti: Rettangolo): { u: number; v: number } {
  return { u: (x - limiti.minX) * PX_PER_METRO, v: (z - limiti.minZ) * PX_PER_METRO };
}

/**
 * La parte del canvas del mondo da mostrare: quadrato di `lato` metri centrato sul giocatore, spostato
 * dentro il canvas vicino ai bordi (lì il giocatore non è più al centro). `lato` del risultato è in pixel.
 */
export function finestra(
  xGiocatore: number,
  zGiocatore: number,
  limiti: Rettangolo,
  lato: number = LATO_METRI,
): { u0: number; v0: number; lato: number } {
  const latoPx = lato * PX_PER_METRO;
  const larghezza = (limiti.maxX - limiti.minX) * PX_PER_METRO;
  const altezza = (limiti.maxZ - limiti.minZ) * PX_PER_METRO;
  const { u, v } = mondoInPixel(xGiocatore, zGiocatore, limiti);
  const u0 = Math.max(0, Math.min(u - latoPx / 2, larghezza - latoPx));
  const v0 = Math.max(0, Math.min(v - latoPx / 2, altezza - latoPx));
  return { u0, v0, lato: latoPx };
}
