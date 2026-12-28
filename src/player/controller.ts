// Controller del giocatore: logica pura, nessun three e nessun DOM.
// Non gestisce vite né invulnerabilità: segnala soltanto (colpito, caduto).
import { STEP_HEIGHT, bodyOverlaps, moveBody } from '../world/collide';
import { groundBelow, type Solid, type Vec3 } from '../world/solids';
import { GRAVITY, jumpSpeed, type AbilityProfile } from './profiles';

export const STAND_HEIGHT = 1.8;
export const CROUCH_HEIGHT = 1.0;
export const PLAYER_RADIUS = 0.35;
export const FALL_LIMIT_Y = -4;
/** dt oltre questo valore viene suddiviso; oltre MAX_TOTAL_DT viene troncato. */
const MAX_DT = 0.05;
const SUB_DT = 1 / 60;
const MAX_TOTAL_DT = 0.25;
const COYOTE_TIME = 0.1;
const JUMP_BUFFER = 0.1;
const WALK_THRESHOLD = 0.5;
const KNOCK_TIME = 0.35;
const KNOCK_SPEED = 5;
const KNOCK_HOP = 4;
/**
 * Distanza minima dal bordo di una lastra perché valga come punto sicuro: abbastanza da non
 * ricadere subito nel vuoto. Su lastre strette (passerelle) si ferma a due quinti della lato più corto.
 */
export const SAFE_MARGIN = 1.5;

/** Poteri dei bonus di movimento, passati a ogni passo. */
export interface Poteri {
  /** Moltiplicatore delle velocità (turbo = 2). */
  velocita: number;
  /** Moltiplicatore dell'altezza del salto (super salto = 2). */
  salto: number;
  /** Volo: niente gravità, salto tenuto sale, accovacciarsi scende. */
  vola: boolean;
  /** Dopo il volo, finché non si tocca terra: caduta limitata. */
  discesa: boolean;
}

export const POTERI_NORMALI: Readonly<Poteri> = {
  velocita: 1,
  salto: 1,
  vola: false,
  discesa: false,
};

/** Volo: velocità verticale, salita massima sopra il suolo e quota assoluta massima. */
const FLY_SPEED = 4;
const FLY_ABOVE_GROUND = 8;
const FLY_MAX_Y = 11;
/** Discesa dopo il volo: velocità massima di caduta. */
const DESCENT_SPEED = 2;
/** Spostamento orizzontale massimo per sottopasso (un tronco di 0,4 m non va mai attraversato). */
const MAX_STEP_DIST = 0.3;

export type GroundHook = (x: number, z: number) => number | null;

/** moveY positivo = avanti (joystick in su), moveX positivo = destra. */
export interface PlayerInput {
  moveX: number;
  moveY: number;
  walk: boolean;
  jump: boolean;
  crouch: boolean;
}

export type PlayerMode =
  'fermo' | 'cammina' | 'corre' | 'salta' | 'cade' | 'accovacciato' | 'colpito' | 'vola';

export type PlayerEvent = { type: 'colpito'; hazardId: number } | { type: 'caduto' };

export interface PlayerState {
  position: Vec3;
  velocity: Vec3;
  /** Direzione del personaggio come rotazione attorno a y (0 = guarda verso +z). */
  facing: number;
  mode: PlayerMode;
  grounded: boolean;
  crouching: boolean;
  /** Ultima posizione ferma sicura: a terra su una scatola `fisso`, ben dentro il bordo. */
  safePoint: Vec3;
  coyote: number;
  jumpBuffer: number;
  prevJump: boolean;
  hitTimer: number;
  knock: { x: number; z: number };
  fallen: boolean;
}

export function createPlayer(spawn: Vec3): PlayerState {
  return {
    position: { ...spawn },
    velocity: { x: 0, y: 0, z: 0 },
    facing: 0,
    mode: 'fermo',
    grounded: false,
    crouching: false,
    safePoint: { ...spawn },
    coyote: 0,
    jumpBuffer: 0,
    prevJump: false,
    hitTimer: 0,
    knock: { x: 0, z: 0 },
    fallen: false,
  };
}

/** Spinge il giocatore via da `from` (orizzontale) con un piccolo balzo; modo `colpito`. */
export function applyKnockback(state: PlayerState, from: Vec3): void {
  let dx = state.position.x - from.x;
  let dz = state.position.z - from.z;
  let len = Math.hypot(dx, dz);
  if (len < 1e-6) {
    dx = -Math.sin(state.facing);
    dz = -Math.cos(state.facing);
    len = 1;
  }
  state.knock = { x: (dx / len) * KNOCK_SPEED, z: (dz / len) * KNOCK_SPEED };
  state.velocity.y = KNOCK_HOP;
  state.grounded = false;
  state.hitTimer = KNOCK_TIME;
  state.mode = 'colpito';
}

/**
 * Riporta il giocatore in `position` da fermo (rinascita, ritorno alla partenza) e azzera
 * velocità, accovacciato, spinta e timer. Se la destinazione compenetra una scatola, cerca
 * il punto libero più vicino spostandosi in orizzontale. Il punto sicuro diventa la destinazione.
 */
export function teleport(state: PlayerState, position: Vec3, solids: readonly Solid[] = []): void {
  const dest = freeSpot(position, solids);
  state.position = { ...dest };
  state.velocity = { x: 0, y: 0, z: 0 };
  state.grounded = false;
  state.crouching = false;
  state.knock = { x: 0, z: 0 };
  state.coyote = 0;
  state.jumpBuffer = 0;
  state.hitTimer = 0;
  state.fallen = false;
  state.mode = 'fermo';
  state.safePoint = { ...dest };
}

function freeSpot(p: Vec3, solids: readonly Solid[]): Vec3 {
  const fits = (q: Vec3): boolean =>
    !bodyOverlaps({ position: q, radius: PLAYER_RADIUS, height: STAND_HEIGHT }, solids);
  if (fits(p)) return p;
  for (let ring = 1; ring <= 40; ring++) {
    const d = ring * 0.25;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const q = { x: p.x + Math.cos(a) * d, y: p.y, z: p.z + Math.sin(a) * d };
      if (fits(q)) return q;
    }
  }
  return p;
}

/**
 * Avanza di `dt` secondi. `cameraYaw` come rotazione.y di three: con yaw 0 "avanti" è -z,
 * e cresce girando in senso antiorario visto dall'alto. Le scatole spingibili possono
 * essere modificate sul posto.
 */
export function stepPlayer(
  state: PlayerState,
  input: PlayerInput,
  cameraYaw: number,
  profile: AbilityProfile,
  solids: readonly Solid[],
  dt: number,
  groundHeightAt?: GroundHook,
  poteri: Readonly<Poteri> = POTERI_NORMALI,
): PlayerEvent[] {
  let total = dt;
  let n = 1;
  if (dt > MAX_DT) {
    // dt grande (scheda lenta, ritorno dal background): passi da al più 1/60, con tetto
    total = Math.min(dt, MAX_TOTAL_DT);
    n = Math.ceil(total / SUB_DT - 1e-9);
  }
  // turbo: sottopassi corti, così non si salta oltre una scatola sottile
  if (poteri.velocita > 1)
    n = Math.max(n, Math.ceil((profile.corsa * poteri.velocita * total) / MAX_STEP_DIST - 1e-9));
  if (n === 1)
    return stepOnce(state, input, cameraYaw, profile, solids, total, groundHeightAt, poteri);
  const events: PlayerEvent[] = [];
  for (let i = 0; i < n; i++)
    events.push(
      ...stepOnce(state, input, cameraYaw, profile, solids, total / n, groundHeightAt, poteri),
    );
  return events;
}

function stepOnce(
  state: PlayerState,
  input: PlayerInput,
  cameraYaw: number,
  profile: AbilityProfile,
  solids: readonly Solid[],
  dt: number,
  groundHeightAt: GroundHook | undefined,
  poteri: Readonly<Poteri>,
): PlayerEvent[] {
  const events: PlayerEvent[] = [];
  const hit = state.hitTimer > 0;

  // accovacciato: ci si rialza solo se sopra c'è spazio
  if (input.crouch && !poteri.vola) state.crouching = true;
  else if (state.crouching) {
    const canStand = !bodyOverlaps(
      { position: state.position, radius: PLAYER_RADIUS, height: STAND_HEIGHT },
      solids,
    );
    if (canStand) state.crouching = false;
  }

  // movimento orizzontale: direzione relativa alla camera, controllo pieno anche in aria
  let mag = Math.hypot(input.moveX, input.moveY);
  let moving = false;
  let walking = false;
  let vx = 0;
  let vz = 0;
  if (hit) {
    vx = state.knock.x;
    vz = state.knock.z;
  } else if (mag > 0.01) {
    moving = true;
    const sin = Math.sin(cameraYaw);
    const cos = Math.cos(cameraYaw);
    const dx = (cos * input.moveX - sin * input.moveY) / mag;
    const dz = (-sin * input.moveX - cos * input.moveY) / mag;
    mag = Math.min(mag, 1);
    walking = input.walk || mag < WALK_THRESHOLD;
    const speed = state.crouching
      ? profile.accovacciato
      : walking
        ? profile.camminata
        : profile.corsa;
    vx = dx * speed * poteri.velocita;
    vz = dz * speed * poteri.velocita;
    state.facing = Math.atan2(dx, dz);
  }
  state.velocity.x = vx;
  state.velocity.z = vz;

  // salto: coyote time e salto memorizzato (serve il fronte di salita)
  const rising = input.jump && !state.prevJump;
  state.prevJump = input.jump;
  state.jumpBuffer = rising ? JUMP_BUFFER : Math.max(0, state.jumpBuffer - dt);
  state.coyote = state.grounded ? COYOTE_TIME : Math.max(0, state.coyote - dt);
  if (poteri.vola) state.jumpBuffer = 0;
  if (!poteri.vola && state.jumpBuffer > 0 && state.coyote > 0 && !state.crouching && !hit) {
    state.velocity.y = jumpSpeed(profile) * Math.sqrt(poteri.salto);
    state.jumpBuffer = 0;
    state.coyote = 0;
    state.grounded = false;
  }
  // a terra e senza saltare: in discesa ci si aggancia al suolo (gradini fino a 0,35 m)
  const snapDown = state.grounded && !poteri.vola ? STEP_HEIGHT : 0;

  let dy: number;
  if (poteri.vola) {
    // volo: niente gravità; quota massima 8 m sopra il suolo sotto di noi e mai oltre 11
    const vy = input.jump && !hit ? FLY_SPEED : input.crouch && !hit ? -FLY_SPEED : 0;
    const suolo = groundBelow(solids, state.position.x, state.position.z, state.position.y) ?? 0;
    const tetto = Math.min(suolo + FLY_ABOVE_GROUND, FLY_MAX_Y);
    dy = Math.min(vy * dt, Math.max(0, tetto - state.position.y));
    state.velocity.y = vy;
  } else if (poteri.discesa && !state.grounded && state.velocity.y <= 0) {
    // discesa piano dopo il volo
    const v0 = state.velocity.y;
    const v1 = Math.max(v0 - GRAVITY * dt, -DESCENT_SPEED);
    dy = ((v0 + v1) / 2) * dt;
    state.velocity.y = v1;
  } else {
    // gravità (integrazione esatta per la parabola)
    dy = state.velocity.y * dt - 0.5 * GRAVITY * dt * dt;
    state.velocity.y -= GRAVITY * dt;
  }

  const body = {
    position: state.position,
    radius: PLAYER_RADIUS,
    height: state.crouching ? CROUCH_HEIGHT : STAND_HEIGHT,
  };
  const res = moveBody(body, { x: vx * dt, y: dy, z: vz * dt }, solids, {
    canPush: profile.canPush,
    snapDown,
    groundHeightAt,
  });
  state.position = res.position;
  state.grounded = res.grounded;
  if (res.grounded || (res.hitCeiling && state.velocity.y > 0)) state.velocity.y = 0;
  if (poteri.vola && res.hitCeiling) state.velocity.y = 0;
  if (res.hazardId !== null) events.push({ type: 'colpito', hazardId: res.hazardId });

  if (state.hitTimer > 0) state.hitTimer = Math.max(0, state.hitTimer - dt);

  // modo
  if (state.hitTimer > 0) state.mode = 'colpito';
  else if (poteri.vola && !state.grounded) state.mode = 'vola';
  else if (!state.grounded) state.mode = state.velocity.y > 0 ? 'salta' : 'cade';
  else if (state.crouching) state.mode = 'accovacciato';
  else if (moving) state.mode = walking ? 'cammina' : 'corre';
  else state.mode = 'fermo';

  if (state.grounded && res.hazardId === null && state.mode !== 'colpito')
    updateSafePoint(state, solids);

  if (state.position.y < FALL_LIMIT_Y && !state.fallen) {
    state.fallen = true;
    events.push({ type: 'caduto' });
  }
  return events;
}

function updateSafePoint(state: PlayerState, solids: readonly Solid[]): void {
  const p = state.position;
  for (const s of solids) {
    // in piedi su un masso non vale
    if (
      s.kind === 'spingibile' &&
      Math.abs(s.max.y - p.y) <= 0.01 &&
      p.x + PLAYER_RADIUS > s.min.x &&
      p.x - PLAYER_RADIUS < s.max.x &&
      p.z + PLAYER_RADIUS > s.min.z &&
      p.z - PLAYER_RADIUS < s.max.z
    )
      return;
  }
  for (const s of solids) {
    if (s.kind !== 'fisso' || Math.abs(s.max.y - p.y) > 0.01) continue;
    const margin = Math.min(SAFE_MARGIN, 0.4 * Math.min(s.max.x - s.min.x, s.max.z - s.min.z));
    if (
      p.x >= s.min.x + margin &&
      p.x <= s.max.x - margin &&
      p.z >= s.min.z + margin &&
      p.z <= s.max.z - margin
    ) {
      state.safePoint = { ...p };
      return;
    }
  }
}
