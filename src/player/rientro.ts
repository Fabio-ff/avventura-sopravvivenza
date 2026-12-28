// Rientro da posti irraggiungibili dopo un potere di movimento (turbo, super salto, volo).
// Logica pura. Senza poteri non scatta mai: le abilità dei personaggi restano come sono.
import type { Solid, Vec3 } from '../world/solids';
import { teleport, type PlayerState } from './controller';
import { armInputGate, facingToward, type InputGate } from './respawn';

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
