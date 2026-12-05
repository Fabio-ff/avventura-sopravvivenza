// Aiuti per i test dei percorsi: cammina da waypoint a waypoint sul vero level.json con stepPlayer a 1/60 s.
import levelJson from '../src/missions/palestra/level.json';
import { toSolids, validateLevel } from '../src/world/build-level';
import {
  createPlayer,
  stepPlayer,
  type PlayerEvent,
  type PlayerInput,
  type PlayerState,
} from '../src/player/controller';
import { profileFor } from '../src/player/profiles';
import type { Solid, Vec3 } from '../src/world/solids';

const level = validateLevel(levelJson);
export const DT = 1 / 60;

/** Dentro la recinzione: la sala, oppure il corridoio laterale. */
export function inside(p: Vec3): boolean {
  const hall = p.x >= -10 && p.x <= 10 && p.z >= -91 && p.z <= 9;
  const corridor = p.x >= 10 && p.x <= 14 && p.z >= -73 && p.z <= -37;
  return hall || corridor;
}

export interface Waypoint {
  x: number;
  z: number;
  walk?: boolean;
  crouch?: boolean;
  /** Tiene premuto salto finché questa condizione è vera. */
  jumpWhen?: (p: Vec3) => boolean;
  /** Raggio di arrivo, in metri. */
  reach?: number;
}

export interface Result {
  state: PlayerState;
  events: PlayerEvent[];
  outside: boolean;
  solids: Solid[];
  maxY: number;
  /** Quota più bassa toccata dal personaggio durante il percorso. */
  minY: number;
}

/** Cammina da waypoint a waypoint con camera a yaw 0 (avanti = -z, destra = +x). */
export function run(
  profileId: string,
  start: Vec3,
  waypoints: Waypoint[],
  solids: Solid[] = toSolids(level),
  /** Se vero, l'ultimo waypoint può restare irraggiungibile (si spinge contro un muro). */
  pushLast = false,
): Result {
  const profile = profileFor(profileId);
  const state = createPlayer(start);
  const events: PlayerEvent[] = [];
  let outside = false;
  let maxY = start.y;
  let minY = start.y;
  let i = 0;
  for (let n = 0; n < 60 * 90 && i < waypoints.length; n++) {
    const w = waypoints[i]!;
    const dx = w.x - state.position.x;
    const dz = w.z - state.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < (w.reach ?? 0.4)) {
      i++;
      continue;
    }
    const input: PlayerInput = {
      moveX: dx / dist,
      moveY: -dz / dist,
      walk: w.walk ?? false,
      jump: w.jumpWhen ? w.jumpWhen(state.position) : false,
      crouch: w.crouch ?? false,
    };
    events.push(...stepPlayer(state, input, 0, profile, solids, DT));
    if (!inside(state.position)) outside = true;
    maxY = Math.max(maxY, state.position.y);
    minY = Math.min(minY, state.position.y);
  }
  if (i < waypoints.length && !(pushLast && i === waypoints.length - 1))
    throw new Error(`bloccato al waypoint ${i} in ${JSON.stringify(state.position)}`);
  // si lascia riposare un istante
  const idle: PlayerInput = { moveX: 0, moveY: 0, walk: false, jump: false, crouch: false };
  for (let n = 0; n < 60; n++) stepPlayer(state, idle, 0, profile, solids, DT);
  return { state, events, outside, solids, maxY, minY };
}
