// Rientro da posti irraggiungibili dopo un potere di movimento (turbo, super salto, volo).
// Logica pura. Senza poteri non scatta mai: le abilità dei personaggi restano come sono.
import type { Solid, Vec3 } from '../world/solids';
import { teleport, type PlayerState, type Poteri } from './controller';
import type { LivesState } from './lives';
import { armInputGate, facingToward, handleFall, type InputGate } from './respawn';

export interface Rientro {
  /** Si arma quando un potere di movimento finisce; si disarma toccando una cella raggiungibile. */
  armato: boolean;
  /** Ultima posizione a terra in una cella raggiungibile. */
  ultimo: Vec3;
}

export function createRientro(p: Vec3): Rientro {
  return { armato: false, ultimo: { ...p } };
}

/** Un potere di movimento è appena finito. */
export function armaRientro(r: Rientro): void {
  r.armato = true;
}

/** Ripartenza o cambio di personaggio: niente rientro in sospeso. */
export function azzeraRientro(r: Rientro, p: Vec3): void {
  r.armato = false;
  r.ultimo.x = p.x;
  r.ultimo.y = p.y;
  r.ultimo.z = p.z;
}

/**
 * A ogni passo. Restituisce dove riportare il personaggio (chi chiama fa `teleport`), altrimenti null.
 * `raggiungibile` dice se una cella si raggiunge dalla partenza con il salto normale del personaggio.
 */
export function aggiornaRientro(
  r: Rientro,
  state: PlayerState,
  raggiungibile: (x: number, z: number) => boolean,
  potereMovimento: boolean,
): Vec3 | null {
  if (!state.grounded) return null;
  const p = state.position;
  if (raggiungibile(p.x, p.z)) {
    r.ultimo.x = p.x;
    r.ultimo.y = p.y;
    r.ultimo.z = p.z;
    r.armato = false;
    return null;
  }
  if (r.armato && !potereMovimento) {
    r.armato = false;
    return r.ultimo;
  }
  return null;
}

/** Caduta nel vuoto durante la discesa dopo il volo: punto sicuro, nessuna vita persa. */
export function rientraSenzaDanno(
  player: PlayerState,
  solids: readonly Solid[],
  gate: InputGate,
): void {
  const heading = facingToward(player.position, player.safePoint);
  teleport(player, player.safePoint, solids);
  if (heading !== null) player.facing = heading;
  armInputGate(gate);
}

/**
 * Esegue il rientro restituito da `aggiornaRientro`: porta il personaggio a `dest` e blocca brevemente i comandi,
 * come dopo "Riprova!". Il punto sicuro resta quello di prima se sta in una cella raggiungibile (`teleport` lo
 * sposterebbe su `dest`, magari a filo di un fossato); altrimenti, se era su un tetto raggiunto col potere,
 * diventa `dest`, così una caduta successiva non riporta lassù.
 */
export function eseguiRientro(
  player: PlayerState,
  dest: Vec3,
  solids: readonly Solid[],
  gate: InputGate,
  raggiungibile: (x: number, z: number) => boolean,
): void {
  const salvo = player.safePoint;
  teleport(player, dest, solids);
  if (raggiungibile(salvo.x, salvo.z)) player.safePoint = salvo;
  armInputGate(gate);
}

/**
 * Evento `caduto`. Durante la discesa dopo il volo: punto sicuro senza perdere vite (e la discesa finisce).
 * Altrimenti la caduta solita, che con l'immunità non toglie vite. Vero se il personaggio è stato spostato.
 */
export function gestisciCaduta(
  player: PlayerState,
  lives: LivesState,
  solids: readonly Solid[],
  gate: InputGate,
  poteri: Poteri,
  immune: boolean,
): boolean {
  if (poteri.discesa) {
    poteri.discesa = false;
    rientraSenzaDanno(player, solids, gate);
    return true;
  }
  return handleFall(player, lives, solids, gate, immune);
}
